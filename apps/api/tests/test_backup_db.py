"""Restores backups on a real, throwaway Postgres. Skipped unless MIGRATION_TEST_DATABASE_URL is set
(see tests/test_migrations.py). Never point it at real data."""

import json
from copy import deepcopy
from pathlib import Path

import pytest
import sqlalchemy as sa
from factories import actor
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session
from test_cvs_db import _seed_cv
from test_migrations import URL, alembic, roles_sync, wipe

from aptum_api.core.dependencies import get_current_user, get_db
from aptum_api.main import app
from aptum_api.modules.companies.models import Company
from aptum_api.modules.cvs.models import CV
from aptum_api.modules.roles.repository import RoleRepository
from aptum_api.modules.skill_categories.models import SkillCategory
from aptum_api.modules.users.service import UserService

pytestmark = pytest.mark.skipif(not URL, reason="MIGRATION_TEST_DATABASE_URL not set")


class Api:
    """Two accounts: `ana` has a CV, `bruno` has the empty CV of a new account."""

    def __init__(self, engine: sa.Engine) -> None:
        self.engine = engine
        self.http = TestClient(app)
        self.ids = {}

    def sign_in(self, name: str) -> None:
        user = actor("user", self.ids[name], permissions={"cv:manage_multiple"})
        app.dependency_overrides[get_current_user] = lambda: user

    def post(self, path: str, body: dict, status: int = 200):
        response = self.http.post(f"/backup/{path}", json=body)
        assert response.status_code == status, response.text
        return response.json()

    def cvs(self) -> list[dict]:
        return self.http.get("/cvs").json()

    def export(self) -> dict:
        return self.post("export", {"cv_ids": [cv["id"] for cv in self.cvs()]})

    def scalar(self, query):
        with Session(self.engine) as session:
            return session.scalar(query)


@pytest.fixture
def api():
    wipe()
    alembic("upgrade", "head")
    roles_sync()
    engine = sa.create_engine(URL)

    def db():
        with Session(engine, autoflush=False) as session:
            yield session

    api = Api(engine)
    with Session(engine, autoflush=False) as session:
        for name in ("ana", "bruno"):
            user, cv = UserService(session).add(
                f"{name}@example.com", RoleRepository(session).get_by_name("user"), None
            )
            session.commit()
            api.ids[name] = user.id
            if name == "ana":
                _seed_cv(session, cv)
                session.add(SkillCategory(cv_id=cv.id, name="Empty", position=2))
                session.commit()
    app.dependency_overrides[get_db] = db
    api.sign_in("ana")
    yield api
    app.dependency_overrides.clear()
    engine.dispose()


def _accept(preview: dict) -> list[dict]:
    return [
        {
            "index": cv["index"],
            "action": cv["suggested_action"],
            "name": cv["suggested_name"],
            "replace_cv_id": cv["suggested_cv_id"],
        }
        for cv in preview["cvs"]
        if cv["suggested_action"] != "skip"
    ]


def test_five_cvs_move_to_a_new_account_unchanged(api):
    main = api.cvs()[0]["id"]
    for name in ("B", "C", "D", "E"):
        assert api.http.post("/cvs", json={"name": name, "source_cv_id": main}).status_code == 201
    backup = api.export()

    api.sign_in("bruno")
    preview = api.post("preview", backup)
    assert [p["suggested_action"] for p in preview["cvs"]] == ["replace", "add", "add", "add", "add"]
    restored = api.post("restore", {"backup": backup, "cvs": _accept(preview)})
    assert len(restored) == 5 and restored[0]["is_default"]
    assert api.export()["profiles"] == backup["profiles"]
    assert api.http.get("/cvs/current/export").status_code == 200


def test_a_file_saved_with_0_6_0_still_restores(api):
    backup = json.loads((Path(__file__).parent / "golden" / "backup_0_6_0.json").read_text())
    assert (backup["format_version"], backup["api_version"]) == (1, "0.5.0")
    api.sign_in("bruno")
    preview = api.post("preview", backup)
    assert [(cv["name"], cv["suggested_action"]) for cv in preview["cvs"]] == [
        ("Developer", "replace"),
        ("Mobile", "add"),
    ]
    restored = api.post("restore", {"backup": backup, "cvs": _accept(preview)})
    assert [cv["name"] for cv in restored] == ["Developer", "Mobile"]
    assert "target_role" not in backup["profiles"][0]
    exported = api.export()
    assert exported["profiles"] == [{**cv, "target_role": None} for cv in backup["profiles"]]
    assert set(exported) == set(backup)


def test_the_target_role_is_in_the_backup_and_does_not_fill_an_empty_cv(api):
    assert api.http.patch("/cvs/current", json={"target_role": "Data analyst"}).status_code == 200
    backup = api.export()
    assert (backup["format_version"], backup["profiles"][0]["target_role"]) == (1, "Data analyst")
    api.sign_in("bruno")
    assert api.http.patch("/cvs/current", json={"target_role": "Designer"}).status_code == 200
    preview = api.post("preview", backup)
    assert preview["cvs"][0]["suggested_action"] == "replace"
    api.post("restore", {"backup": backup, "cvs": _accept(preview)})
    assert api.export()["profiles"] == backup["profiles"]


def test_replacing_keeps_the_cv_and_drops_its_content(api):
    backup = api.export()
    [mine] = api.cvs()
    assert api.http.patch("/cvs/current", json={"headline": "Changed"}).status_code == 200
    choice = {"index": 0, "action": "replace", "name": "Restored", "replace_cv_id": mine["id"]}
    [after] = api.post("restore", {"backup": backup, "cvs": [choice]})

    assert (after["id"], after["name"], after["is_default"]) == (mine["id"], "Restored", True)
    assert after["headline"] == "Engineer"
    assert api.export()["profiles"] == [{**backup["profiles"][0], "name": "Restored"}]
    assert api.scalar(sa.select(CV.embedding).where(CV.id == mine["id"])) is None


def test_two_cvs_swap_their_names(api):
    api.http.post("/cvs", json={"name": "Blank"})
    backup = api.export()
    first, second = api.cvs()
    choices = [
        {"index": 0, "action": "replace", "name": first["name"], "replace_cv_id": second["id"]},
        {"index": 1, "action": "replace", "name": second["name"], "replace_cv_id": first["id"]},
    ]
    after = api.post("restore", {"backup": backup, "cvs": choices})
    assert [(p["id"], p["name"]) for p in after] == [(first["id"], second["name"]), (second["id"], first["name"])]


def test_the_catalog_gets_what_is_missing_and_keeps_the_rest(api):
    backup = api.export()
    [experience] = backup["profiles"][0]["experiences"]
    backup["profiles"][0]["experiences"] = [
        {**experience, "employer": {**experience["employer"], "name": "ACME", "city": "Lima"}},
        {**experience, "employer": {**experience["employer"], "name": "Nueva", "city": "Lima", "industry": "Unknown"}},
    ]
    backup["profiles"][0]["other_skills"] = ["Swift", "C++", "C#"]
    [preview] = api.post("preview", backup)["cvs"]
    assert preview["skill_matches"] == [{"name": "C#", "becomes": "C++"}]
    choice = {"index": 0, "action": "add", "name": "Copy"}
    api.post("restore", {"backup": backup, "cvs": [choice]})

    assert api.scalar(sa.select(Company.city).where(Company.normalized_name == "acme")) is None
    assert api.scalar(sa.select(Company.city).where(Company.normalized_name == "nueva")) == "Lima"
    assert api.scalar(sa.select(Company.created_by_user_id).where(Company.name == "Nueva")) == api.ids["ana"]
    assert api.export()["profiles"][1]["other_skills"] == ["Swift", "C++"]


def test_a_missing_degree_needs_an_equivalent(api):
    backup = api.export()
    degree = backup["profiles"][0]["educations"][0]["degree"]
    backup["profiles"][0]["educations"][0]["degree"] = "Bachiller"
    assert api.post("preview", backup)["cvs"][0]["missing_degrees"] == ["Bachiller"]
    body = {"backup": backup, "cvs": [{"index": 0, "action": "add", "name": "Copy"}]}
    api.post("restore", body, 400)
    api.post("restore", {**body, "degrees": {"Bachiller": 999999}}, 404)
    degree_id = api.scalar(sa.text("SELECT min(id) FROM degrees"))
    api.post("restore", {**body, "degrees": {"Bachiller": degree_id}})
    assert api.export()["profiles"][1]["educations"][0]["degree"] == degree


@pytest.mark.parametrize(
    ("field", "value", "status"), [("proficiency", "Z9", 400), ("language_code", "xx", 400)]
)
def test_an_unknown_language_is_rejected_from_the_preview(api, field, value, status):
    backup = api.export()
    backup["profiles"][0]["languages"][0][field] = value
    api.post("preview", backup, status)
    body = {"backup": backup, "cvs": [{"index": 0, "action": "add", "name": "Copy"}]}
    api.post("restore", body, status)


def test_a_failure_changes_nothing(api):
    before = api.export()["profiles"]
    backup = api.export()
    broken = deepcopy(backup["profiles"][0])
    broken["name"], broken["is_default"] = "Broken", False
    broken["projects"][0]["description"] = "a\x00b"
    backup["profiles"].append(broken)
    [mine] = api.cvs()
    choices = [
        {"index": 0, "action": "replace", "name": "New name", "replace_cv_id": mine["id"]},
        {"index": 1, "action": "add", "name": "Broken"},
    ]
    api.post("restore", {"backup": backup, "cvs": choices}, 400)
    assert api.export()["profiles"] == before


def test_another_users_cv_cannot_be_replaced(api):
    backup = api.export()
    [mine] = api.cvs()
    api.sign_in("bruno")
    choice = {"index": 0, "action": "replace", "name": "Stolen", "replace_cv_id": mine["id"]}
    api.post("restore", {"backup": backup, "cvs": [choice]}, 404)
