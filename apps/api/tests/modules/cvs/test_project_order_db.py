"""The order of the projects in the CV, its export, its copies and its backup."""

import pytest
import sqlalchemy as sa
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session
from support.factories import actor
from support.postgres import URL, alembic, roles_sync, wipe

from aptum_api.core.dependencies import get_current_user, get_db
from aptum_api.main import app
from aptum_api.modules.roles.repository import RoleRepository
from aptum_api.modules.users.service import UserService

pytestmark = pytest.mark.postgres
PROJECTS = "/cvs/current/projects"
ORDER = f"{PROJECTS}/order"


@pytest.fixture
def client():
    wipe()
    alembic("upgrade", "head")
    roles_sync()
    engine = sa.create_engine(URL)

    def db():
        with Session(engine, autoflush=False) as session:
            yield session

    with Session(engine, autoflush=False) as session:
        user, _ = UserService(session).add("synthetic@example.com", RoleRepository(session).get_by_name("user"), None)
        session.commit()
        user_id = user.id
    app.dependency_overrides[get_db] = db
    app.dependency_overrides[get_current_user] = lambda: actor("user", user_id, permissions={"cv:manage_multiple"})
    yield TestClient(app)
    app.dependency_overrides.clear()
    engine.dispose()


def _add(client, name: str, **fields) -> int:
    response = client.post(PROJECTS, json={"name": name, **fields})
    assert response.status_code == 201
    return response.json()["id"]


def _names(rows: list[dict]) -> list[str]:
    return [row["name"] for row in rows]


def _reordered(client) -> tuple[int, int, int]:
    first, hidden, last = _add(client, "First"), _add(client, "Hidden", is_active=False), _add(client, "Last")
    response = client.put(ORDER, json={"ids": [last, hidden, first]})
    assert response.status_code == 200
    assert _names(response.json()) == ["Last", "Hidden", "First"]
    return first, hidden, last


def test_the_new_order_is_kept_everywhere(client):
    first, _, _ = _reordered(client)
    assert client.patch(f"{PROJECTS}/{first}", json={"description": "Edited"}).status_code == 200
    expected = ["Last", "Hidden", "First"]
    cv = client.get("/cvs/current").json()
    assert _names(cv["projects"]) == _names(client.get(PROJECTS).json()) == expected

    markdown = client.get("/cvs/current/export/markdown").json()["content"]
    assert -1 < markdown.find("Last") < markdown.find("First")

    copy = client.post("/cvs", json={"name": "Copy", "source_cv_id": cv["id"]}).json()
    copied = client.get("/cvs/current", headers={"X-Aptum-CV": copy["id"]}).json()
    assert _names(copied["projects"]) == expected

    backup = client.post("/backup/export", json={"cv_ids": [cv["id"]]}).json()
    assert _names(backup["profiles"][0]["projects"]) == expected
    choice = {"index": 0, "action": "add", "name": "Restored"}
    restored = client.post("/backup/restore", json={"backup": backup, "cvs": [choice]})
    assert restored.status_code == 200
    restored_id = next(row["id"] for row in client.get("/cvs").json() if row["name"] == "Restored")
    content = client.get("/cvs/current", headers={"X-Aptum-CV": restored_id}).json()
    assert _names(content["projects"]) == expected


def test_a_new_project_goes_last_whatever_its_date(client):
    _reordered(client)
    _add(client, "New", start_date="2030-01")
    assert _names(client.get(PROJECTS).json()) == ["Last", "Hidden", "First", "New"]


def test_the_order_needs_every_project_once(client):
    first, hidden, last = _reordered(client)
    for ids in ([first, last], [first, hidden, last, last], [first, hidden, last + 99]):
        assert client.put(ORDER, json={"ids": ids}).status_code == 400
    assert client.put(ORDER, json={"ids": []}).status_code == 422
    assert _names(client.get(PROJECTS).json()) == ["Last", "Hidden", "First"]
