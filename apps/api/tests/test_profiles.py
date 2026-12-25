"""Several profiles per account: choosing one with `X-Aptum-Profile` and managing them in /profiles.
Stubbed repositories, in-memory rows; tests/test_profiles_db.py covers the real queries."""

from datetime import UTC, date, datetime
from types import SimpleNamespace
from uuid import UUID, uuid4

import pytest
from factories import CATEGORIES, FakeSession, actor, base_profile
from fastapi.testclient import TestClient
from sqlalchemy.exc import IntegrityError

from aptum_api.common.constants import MAX_PROFILES_PER_USER
from aptum_api.core.dependencies import get_current_user, get_db
from aptum_api.db.base import Base
from aptum_api.main import app
from aptum_api.modules.profile.duplicate import COPIED_MODELS, copy_cv, copy_profile
from aptum_api.modules.profile.models import Profile
from aptum_api.modules.profile.repository import ProfileRepository
from aptum_api.modules.skill_categories.models import SkillCategory
from aptum_api.modules.skill_categories.repository import SkillCategoryRepository
from aptum_api.modules.users.repository import UserRepository

ANA, BRUNO = 7, 8
MAIN, MOBILE, BRUNOS, UNKNOWN = (UUID(int=0x4000_8000 << 64 | number) for number in (70, 71, 80, 999))
CATEGORY_IDS = {MAIN: 1, MOBILE: 2, BRUNOS: 3}
MANAGE = {"profile:manage_multiple"}
HEADER = "X-Aptum-Profile"


def _profile(profile_id: UUID, user_id: int, name: str, is_default: bool) -> Profile:
    profile = base_profile(headline=name, available_immediately=False, work_preferences=[])
    profile.id, profile.user_id, profile.name, profile.is_default = profile_id, user_id, name, is_default
    profile.created_at = datetime(2026, 1, 1, tzinfo=UTC)
    for experience in profile.experiences:
        for index, function in enumerate(experience.functions):
            function.id = index
    profile.educations[0].degree_id = profile.educations[0].degree.id
    return profile


@pytest.fixture
def world(monkeypatch):
    rows = {
        MAIN: _profile(MAIN, ANA, "Main", True),
        MOBILE: _profile(MOBILE, ANA, "Mobile", False),
        BRUNOS: _profile(BRUNOS, BRUNO, "Main", True),
    }
    state = SimpleNamespace(session=FakeSession(), rows=rows, locked=[])

    def list_by_user(self, user_id):
        return sorted((p for p in rows.values() if p.user_id == user_id), key=lambda p: (not p.is_default, p.created_at, p.id))

    def get_owned(self, user_id, profile_id):
        return next((p for p in list_by_user(self, user_id) if p.id == profile_id), None)

    def add(self, profile):
        profile.id = uuid4()
        profile.created_at = datetime(2026, 1, 2, tzinfo=UTC)
        rows[profile.id] = profile
        return profile

    monkeypatch.setattr(ProfileRepository, "list_by_user", list_by_user)
    monkeypatch.setattr(ProfileRepository, "get_owned", get_owned)
    monkeypatch.setattr(
        ProfileRepository, "get_by_user_id", lambda self, user_id: next(iter(list_by_user(self, user_id)), None)
    )
    monkeypatch.setattr(ProfileRepository, "add", add)
    monkeypatch.setattr(ProfileRepository, "delete_row", lambda self, row: rows.pop(row.id))
    monkeypatch.setattr(UserRepository, "get_for_update", lambda self, user_id: state.locked.append(user_id))
    monkeypatch.setattr(
        SkillCategoryRepository,
        "list_for",
        lambda self, profile_id: [
            SkillCategory(id=CATEGORY_IDS.get(profile_id, 9), profile_id=profile_id, name="Backend", position=1)
        ],
    )
    state.session.flush = lambda: None
    app.dependency_overrides[get_db] = lambda: state.session
    yield state
    app.dependency_overrides.clear()


def as_user(user_id: int, permissions=frozenset()) -> TestClient:
    app.dependency_overrides[get_current_user] = lambda: actor("user", user_id, permissions=permissions)
    return TestClient(app)


def test_without_the_header_the_default_profile_is_used(world):
    data = as_user(ANA).get("/profile/me").json()
    assert (data["id"], data["name"], data["is_default"]) == (str(MAIN), "Main", True)


def test_the_header_chooses_the_profile_to_read_and_write(world):
    client = as_user(ANA)
    assert client.get("/profile/me", headers={HEADER: str(MOBILE)}).json()["id"] == str(MOBILE)
    assert client.patch("/profile/me", headers={HEADER: str(MOBILE)}, json={"headline": "iOS"}).status_code == 200
    assert (world.rows[MOBILE].headline, world.rows[MAIN].headline) == ("iOS", "Main")
    categories = client.get("/profile/me/skill-categories", headers={HEADER: str(MOBILE)}).json()
    assert [c["id"] for c in categories] == [CATEGORY_IDS[MOBILE]]


def test_cv_and_its_settings_follow_the_chosen_profile(world):
    client = as_user(ANA)
    markdown = client.get("/cv/export/markdown", headers={HEADER: str(MOBILE)}).json()["content"]
    assert "Mobile" in markdown.splitlines()[2]
    client.patch("/cv/settings", headers={HEADER: str(MOBILE)}, json={"template_id": "modern"})
    assert (world.rows[MOBILE].preferred_template, world.rows[MAIN].preferred_template) == ("modern", None)


REQUESTS = [
    ("GET", "/profile/me", None),
    ("PATCH", "/profile/me", {"headline": "x"}),
    ("GET", "/profile/me/experiences", None),
    ("GET", "/profile/me/skill-categories", None),
    ("POST", "/profile/me/skill-categories", {"name": "Data"}),
    ("GET", "/cv/export", None),
    ("PATCH", "/cv/settings", {"template_id": "modern"}),
    ("POST", "/matching/", {"job_description": "x"}),
]


@pytest.mark.parametrize(("method", "url", "body"), REQUESTS)
@pytest.mark.parametrize(
    ("value", "status"),
    [
        (str(BRUNOS), 404),
        (str(UNKNOWN), 404),
        ("abc", 422),
        ("", 422),
        ("70", 422),
        (f"{{{MAIN}}}", 422),
        (MAIN.hex, 422),
    ],
)
def test_a_bad_header_never_falls_back_to_the_default(world, method, url, body, value, status):
    assert as_user(ANA).request(method, url, json=body, headers={HEADER: value}).status_code == status
    assert world.session.commits == 0


def test_every_cv_route_honours_the_header():
    """A route that forgets it would silently work on the default profile."""
    from aptum_api.core.dependencies import get_selected_profile_id
    from aptum_api.modules.cv.router import router as cv
    from aptum_api.modules.matching.router import router as matching
    from aptum_api.modules.profile.router import router as profile
    from aptum_api.modules.skill_categories.router import router as categories

    for router in (cv, matching, profile, categories):
        for route in router.routes:
            assert get_selected_profile_id in {d.call for d in route.dependant.dependencies}, route.path


def test_a_user_lists_only_their_profiles_default_first(world):
    data = as_user(ANA).get("/profiles").json()
    assert [(p["id"], p["name"], p["is_default"]) for p in data] == [
        (str(MAIN), "Main", True),
        (str(MOBILE), "Mobile", False),
    ]
    assert set(data[0]) == {"id", "name", "is_default", "headline", "created_at"}


def test_create_needs_the_permission(world):
    assert as_user(ANA, set()).post("/profiles", json={"name": "AI"}).status_code == 403
    assert len(world.rows) == 3


def test_create_starts_empty_and_is_not_the_default(world):
    response = as_user(ANA, MANAGE).post("/profiles", json={"name": "  AI  "})
    assert response.status_code == 201
    assert (response.json()["name"], response.json()["is_default"]) == ("AI", False)
    created = world.rows[UUID(response.json()["id"])]
    assert created.user_id == ANA and created.experiences == [] and created.first_name is None
    assert world.locked == [ANA]


@pytest.mark.parametrize("name", ["mobile", " MOBILE ", "Móbile"])
def test_create_with_a_repeated_name_is_409(world, name):
    assert as_user(ANA, MANAGE).post("/profiles", json={"name": name}).status_code == 409


@pytest.mark.parametrize("name", ["", "   ", "x" * 61, None])
def test_create_with_a_bad_name_is_422(world, name):
    assert as_user(ANA, MANAGE).post("/profiles", json={"name": name}).status_code == 422


def test_another_users_profile_cannot_be_the_source(world):
    response = as_user(ANA, MANAGE).post("/profiles", json={"name": "AI", "source_profile_id": str(BRUNOS)})
    assert response.status_code == 404 and len(world.rows) == 3


def test_the_limit_counts_only_the_callers_profiles(world):
    client = as_user(ANA, MANAGE)
    for index in range(MAX_PROFILES_PER_USER - 2):
        assert client.post("/profiles", json={"name": f"P{index}"}).status_code == 201
    assert client.post("/profiles", json={"name": "One more"}).status_code == 409
    assert as_user(BRUNO, MANAGE).post("/profiles", json={"name": "AI"}).status_code == 201


def test_data_that_changes_during_the_creation_is_409(world):
    world.session.fail_commit = IntegrityError("INSERT", {}, Exception("duplicate"))
    assert as_user(ANA, MANAGE).post("/profiles", json={"name": "AI"}).status_code == 409
    assert world.session.rollbacks == 1


def test_rename_needs_no_permission_and_checks_the_others_names(world):
    client = as_user(ANA)
    assert client.patch(f"/profiles/{MOBILE}", json={"name": "MOBILE"}).json()["name"] == "MOBILE"
    assert client.patch(f"/profiles/{MOBILE}", json={"name": "main"}).status_code == 409


def test_set_default_moves_it(world):
    response = as_user(ANA).put(f"/profiles/{MOBILE}/default")
    assert response.status_code == 200 and response.json()["is_default"] is True
    assert (world.rows[MAIN].is_default, world.rows[BRUNOS].is_default) == (False, True)
    assert as_user(ANA).get("/profile/me").json()["id"] == str(MOBILE)


def test_delete_keeps_the_default(world):
    client = as_user(ANA)
    assert client.delete(f"/profiles/{MAIN}").status_code == 409
    assert client.delete(f"/profiles/{MOBILE}").status_code == 204
    assert set(world.rows) == {MAIN, BRUNOS}


@pytest.mark.parametrize("profile_id", [BRUNOS, UNKNOWN])
def test_another_users_or_unknown_profile_is_404(world, profile_id):
    client = as_user(ANA, MANAGE)
    assert client.patch(f"/profiles/{profile_id}", json={"name": "X"}).status_code == 404
    assert client.put(f"/profiles/{profile_id}/default").status_code == 404
    assert client.delete(f"/profiles/{profile_id}").status_code == 404


def test_the_path_only_takes_a_uuid(world):
    client = as_user(ANA, MANAGE)
    assert client.patch("/profiles/70", json={"name": "X"}).status_code == 422
    assert client.put("/profiles/70/default").status_code == 422
    assert client.delete("/profiles/70").status_code == 422


def test_the_copy_is_complete_and_independent():
    source = base_profile(preferred_template="modern")
    for row in source.experiences:
        for index, function in enumerate(row.functions):
            function.id = index
    categories = {c.id: SkillCategory(id=c.id + 100, name=c.name) for c in CATEGORIES.values()}
    target = copy_profile(source, "Copy")
    copy_cv(source, target, categories)

    assert (target.name, target.is_default, target.user_id) == ("Copy", False, source.user_id)
    assert (target.headline, target.preferred_template) == (source.headline, "modern")
    assert sorted(e.position for e in target.experiences) == sorted(e.position for e in source.experiences)
    current = next(e for e in target.experiences if e.start_date == date(2023, 1, 1))
    assert [f.description for f in current.functions] == [f.description for f in source.experiences[0].functions]
    assert current.skills == source.experiences[0].skills
    for relation in ("experiences", "educations", "languages", "certifications", "projects", "skills"):
        assert len(getattr(target, relation)) == len(getattr(source, relation)) > 0
        assert not {id(row) for row in getattr(target, relation)} & {id(row) for row in getattr(source, relation)}
    assert {s.category_id for s in target.skills} <= {None, *(c.id for c in categories.values())}
    target.links[0]["label"] = "changed"
    assert source.links[0]["label"] == "LinkedIn"


def test_no_cv_table_is_left_out_of_the_copy():
    owned = {"profiles"}
    while True:
        more = {
            table.name
            for table in Base.metadata.tables.values()
            if any(fk.column.table.name in owned and fk.ondelete == "CASCADE" for fk in table.foreign_keys)
        } - owned
        if not more:
            break
        owned |= more
    assert owned - {"profiles", "experience_skills"} == {model.__tablename__ for model in COPIED_MODELS}
