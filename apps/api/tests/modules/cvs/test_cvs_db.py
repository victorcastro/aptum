"""Several CVs per account against a real, throwaway Postgres: the copy, the default swap and
the cascade (see tests/support/postgres.py)."""

from uuid import uuid4

import pytest
import sqlalchemy as sa
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session
from support.factories import actor
from support.postgres import URL, alembic, roles_sync, seed_cv, wipe

from aptum_api.core.dependencies import get_current_user, get_db
from aptum_api.main import app
from aptum_api.modules.cvs.models import (
    CV,
)
from aptum_api.modules.roles.repository import RoleRepository
from aptum_api.modules.users.service import UserService

pytestmark = pytest.mark.postgres
HEADER = "X-Aptum-CV"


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
        seed_cv(session, session.query(CV).one())
    app.dependency_overrides[get_db] = db
    app.dependency_overrides[get_current_user] = lambda: actor(
        "user", user_id, permissions={"cv:manage_multiple"}
    )
    yield TestClient(app)
    app.dependency_overrides.clear()
    engine.dispose()


def _content(cv: dict) -> dict:
    """The CV without what makes each row unique."""
    drop = {"id", "is_default"}

    def clean(value):
        if isinstance(value, dict):
            return {k: clean(v) for k, v in value.items() if k not in drop}
        return [clean(v) for v in value] if isinstance(value, list) else value

    return clean({k: v for k, v in cv.items() if k != "name"})


def test_copy_edit_swap_and_delete(client):
    main = client.get("/cvs/current").json()
    created = client.post("/cvs", json={"name": "Mobile", "source_cv_id": main["id"]})
    assert created.status_code == 201, created.text
    copy_id = created.json()["id"]
    on_copy = {HEADER: str(copy_id)}

    copy = client.get("/cvs/current", headers=on_copy).json()
    assert copy["id"] == copy_id and _content(copy) == _content(main)
    assert copy["experiences"][0]["id"] != main["experiences"][0]["id"]
    [mine] = client.get("/cvs/current/skill-categories").json()
    [theirs] = client.get("/cvs/current/skill-categories", headers=on_copy).json()
    assert mine["name"] == theirs["name"] and mine["id"] != theirs["id"]
    grouped = client.get("/cvs/current/skills/grouped", headers=on_copy).json()["groups"]
    assert [(g["category"] or {}).get("id") for g in grouped] == [theirs["id"], None]

    experience = f"/cvs/current/experiences/{copy['experiences'][0]['id']}"
    assert client.patch(experience, json={"position": "Hacked"}).status_code == 404
    assert client.patch(experience, json={"position": "iOS Engineer"}, headers=on_copy).status_code == 200
    assert client.delete(f"/cvs/current/skill-categories/{theirs['id']}", headers=on_copy).status_code == 204
    assert client.get("/cvs/current").json() == main
    assert "iOS Engineer" in client.get("/cvs/current/export/markdown", headers=on_copy).json()["content"]
    assert "iOS Engineer" not in client.get("/cvs/current/export/markdown").json()["content"]
    assert client.get("/cvs/current/export", headers=on_copy).status_code == 200

    assert client.put(f"/cvs/{copy_id}/default").status_code == 200
    assert client.get("/cvs/current").json()["id"] == copy_id
    assert client.put(f"/cvs/{main['id']}/default").status_code == 200
    assert client.delete(f"/cvs/{main['id']}").status_code == 409

    assert client.delete(f"/cvs/{copy_id}").status_code == 204
    assert client.get("/cvs/current", headers=on_copy).status_code == 404
    assert client.get("/cvs/current").json() == main
    assert [p["id"] for p in client.get("/cvs").json()] == [main["id"]]


def test_a_new_cv_has_no_content(client):
    created = client.post("/cvs", json={"name": "Blank"}).json()
    blank = client.get("/cvs/current", headers={HEADER: str(created["id"])}).json()
    assert blank["experiences"] == [] and blank["first_name"] is None
    assert client.post("/cvs", json={"name": "blank"}).status_code == 409
    assert client.get("/cvs/current", headers={HEADER: str(uuid4())}).status_code == 404
