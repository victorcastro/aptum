"""Restores backups on a real, throwaway Postgres. Skipped unless MIGRATION_TEST_DATABASE_URL is set
(see tests/test_migrations.py). Never point it at real data."""

from copy import deepcopy

import pytest
import sqlalchemy as sa
from factories import actor
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session
from test_migrations import URL, alembic, roles_sync, wipe
from test_profiles_db import _seed_cv

from aptum_api.core.dependencies import get_current_user, get_db
from aptum_api.main import app
from aptum_api.modules.companies.models import Company
from aptum_api.modules.profile.models import Profile
from aptum_api.modules.roles.repository import RoleRepository
from aptum_api.modules.skill_categories.models import SkillCategory
from aptum_api.modules.users.service import UserService

pytestmark = pytest.mark.skipif(not URL, reason="MIGRATION_TEST_DATABASE_URL not set")


class Api:
    """Two accounts: `ana` has a CV, `bruno` has the empty profile of a new account."""

    def __init__(self, engine: sa.Engine) -> None:
        self.engine = engine
        self.http = TestClient(app)
        self.ids = {}

    def sign_in(self, name: str) -> None:
        user = actor("user", self.ids[name], permissions={"profile:manage_multiple"})
        app.dependency_overrides[get_current_user] = lambda: user

    def post(self, path: str, body: dict, status: int = 200):
        response = self.http.post(f"/backup/{path}", json=body)
        assert response.status_code == status, response.text
        return response.json()

    def profiles(self) -> list[dict]:
        return self.http.get("/profiles").json()

    def export(self) -> dict:
        return self.post("export", {"profile_ids": [profile["id"] for profile in self.profiles()]})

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
            user, profile = UserService(session).add(
                f"{name}@example.com", RoleRepository(session).get_by_name("user"), None
            )
            session.commit()
            api.ids[name] = user.id
            if name == "ana":
                _seed_cv(session, profile)
                session.add(SkillCategory(profile_id=profile.id, name="Empty", position=2))
                session.commit()
    app.dependency_overrides[get_db] = db
    api.sign_in("ana")
    yield api
    app.dependency_overrides.clear()
    engine.dispose()


def _accept(preview: dict) -> list[dict]:
    return [
        {
            "index": profile["index"],
            "action": profile["suggested_action"],
            "name": profile["suggested_name"],
            "replace_profile_id": profile["suggested_profile_id"],
        }
        for profile in preview["profiles"]
        if profile["suggested_action"] != "skip"
    ]


def test_five_profiles_move_to_a_new_account_unchanged(api):
    main = api.profiles()[0]["id"]
    for name in ("B", "C", "D", "E"):
        assert api.http.post("/profiles", json={"name": name, "source_profile_id": main}).status_code == 201
    backup = api.export()

    api.sign_in("bruno")
    preview = api.post("preview", backup)
    assert [p["suggested_action"] for p in preview["profiles"]] == ["replace", "add", "add", "add", "add"]
    restored = api.post("restore", {"backup": backup, "profiles": _accept(preview)})
    assert len(restored) == 5 and restored[0]["is_default"]
    assert api.export()["profiles"] == backup["profiles"]
    assert api.http.get("/cv/export").status_code == 200


def test_replacing_keeps_the_profile_and_drops_its_cv(api):
    backup = api.export()
    [mine] = api.profiles()
    assert api.http.patch("/profile/me", json={"headline": "Changed"}).status_code == 200
    choice = {"index": 0, "action": "replace", "name": "Restored", "replace_profile_id": mine["id"]}
    [after] = api.post("restore", {"backup": backup, "profiles": [choice]})

    assert (after["id"], after["name"], after["is_default"]) == (mine["id"], "Restored", True)
    assert after["headline"] == "Engineer"
    assert api.export()["profiles"] == [{**backup["profiles"][0], "name": "Restored"}]
    assert api.scalar(sa.select(Profile.embedding).where(Profile.id == mine["id"])) is None


def test_two_profiles_swap_their_names(api):
    api.http.post("/profiles", json={"name": "Blank"})
    backup = api.export()
    first, second = api.profiles()
    choices = [
        {"index": 0, "action": "replace", "name": first["name"], "replace_profile_id": second["id"]},
        {"index": 1, "action": "replace", "name": second["name"], "replace_profile_id": first["id"]},
    ]
    after = api.post("restore", {"backup": backup, "profiles": choices})
    assert [(p["id"], p["name"]) for p in after] == [(first["id"], second["name"]), (second["id"], first["name"])]


def test_the_catalog_gets_what_is_missing_and_keeps_the_rest(api):
    backup = api.export()
    [experience] = backup["profiles"][0]["experiences"]
    backup["profiles"][0]["experiences"] = [
        {**experience, "employer": {**experience["employer"], "name": "ACME", "city": "Lima"}},
        {**experience, "employer": {**experience["employer"], "name": "Nueva", "city": "Lima", "industry": "Unknown"}},
    ]
    backup["profiles"][0]["other_skills"] = ["Swift", "C++", "C#"]
    [preview] = api.post("preview", backup)["profiles"]
    assert preview["skill_matches"] == [{"name": "C#", "becomes": "C++"}]
    choice = {"index": 0, "action": "add", "name": "Copy"}
    api.post("restore", {"backup": backup, "profiles": [choice]})

    assert api.scalar(sa.select(Company.city).where(Company.normalized_name == "acme")) is None
    assert api.scalar(sa.select(Company.city).where(Company.normalized_name == "nueva")) == "Lima"
    assert api.scalar(sa.select(Company.created_by_user_id).where(Company.name == "Nueva")) == api.ids["ana"]
    assert api.export()["profiles"][1]["other_skills"] == ["Swift", "C++"]


def test_a_missing_degree_needs_an_equivalent(api):
    backup = api.export()
    degree = backup["profiles"][0]["educations"][0]["degree"]
    backup["profiles"][0]["educations"][0]["degree"] = "Bachiller"
    assert api.post("preview", backup)["profiles"][0]["missing_degrees"] == ["Bachiller"]
    body = {"backup": backup, "profiles": [{"index": 0, "action": "add", "name": "Copy"}]}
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
    body = {"backup": backup, "profiles": [{"index": 0, "action": "add", "name": "Copy"}]}
    api.post("restore", body, status)


def test_a_failure_changes_nothing(api):
    before = api.export()["profiles"]
    backup = api.export()
    broken = deepcopy(backup["profiles"][0])
    broken["name"], broken["is_default"] = "Broken", False
    broken["projects"][0]["description"] = "a\x00b"
    backup["profiles"].append(broken)
    [mine] = api.profiles()
    choices = [
        {"index": 0, "action": "replace", "name": "New name", "replace_profile_id": mine["id"]},
        {"index": 1, "action": "add", "name": "Broken"},
    ]
    api.post("restore", {"backup": backup, "profiles": choices}, 400)
    assert api.export()["profiles"] == before


def test_another_users_profile_cannot_be_replaced(api):
    backup = api.export()
    [mine] = api.profiles()
    api.sign_in("bruno")
    choice = {"index": 0, "action": "replace", "name": "Stolen", "replace_profile_id": mine["id"]}
    api.post("restore", {"backup": backup, "profiles": [choice]}, 404)
