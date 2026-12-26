"""Several CVs per account: choosing one with `X-Aptum-CV` and managing them in /cvs.
Stubbed repositories, in-memory rows; tests/test_cvs_db.py covers the real queries."""

from datetime import UTC, date, datetime
from types import SimpleNamespace
from uuid import UUID, uuid4

import pytest
from factories import CATEGORIES, FakeSession, actor, base_cv
from fastapi.testclient import TestClient
from sqlalchemy.exc import IntegrityError

from aptum_api.common.constants import MAX_CVS_PER_USER
from aptum_api.core.dependencies import get_current_user, get_db
from aptum_api.db.base import Base
from aptum_api.main import app
from aptum_api.modules.cvs.duplicate import COPIED_MODELS, copy_cv, copy_cv_rows
from aptum_api.modules.cvs.models import CV
from aptum_api.modules.cvs.repository import CVRepository
from aptum_api.modules.skill_categories.models import SkillCategory
from aptum_api.modules.skill_categories.repository import SkillCategoryRepository
from aptum_api.modules.users.repository import UserRepository

ANA, BRUNO = 7, 8
MAIN, MOBILE, BRUNOS, UNKNOWN = (UUID(int=0x4000_8000 << 64 | number) for number in (70, 71, 80, 999))
CATEGORY_IDS = {MAIN: 1, MOBILE: 2, BRUNOS: 3}
MANAGE = {"cv:manage_multiple"}
HEADER = "X-Aptum-CV"


def _cv(cv_id: UUID, user_id: int, name: str, is_default: bool) -> CV:
    cv = base_cv(headline=name, available_immediately=False, work_preferences=[])
    cv.id, cv.user_id, cv.name, cv.is_default = cv_id, user_id, name, is_default
    cv.created_at = datetime(2026, 1, 1, tzinfo=UTC)
    for experience in cv.experiences:
        for index, function in enumerate(experience.functions):
            function.id = index
    cv.educations[0].degree_id = cv.educations[0].degree.id
    return cv


@pytest.fixture
def world(monkeypatch):
    rows = {
        MAIN: _cv(MAIN, ANA, "Main", True),
        MOBILE: _cv(MOBILE, ANA, "Mobile", False),
        BRUNOS: _cv(BRUNOS, BRUNO, "Main", True),
    }
    state = SimpleNamespace(session=FakeSession(), rows=rows, locked=[])

    def list_by_user(self, user_id):
        return sorted((p for p in rows.values() if p.user_id == user_id), key=lambda p: (not p.is_default, p.created_at, p.id))

    def get_owned(self, user_id, cv_id):
        return next((p for p in list_by_user(self, user_id) if p.id == cv_id), None)

    def add(self, cv):
        cv.id = uuid4()
        cv.created_at = datetime(2026, 1, 2, tzinfo=UTC)
        rows[cv.id] = cv
        return cv

    monkeypatch.setattr(CVRepository, "list_by_user", list_by_user)
    monkeypatch.setattr(CVRepository, "get_owned", get_owned)
    monkeypatch.setattr(
        CVRepository, "get_by_user_id", lambda self, user_id: next(iter(list_by_user(self, user_id)), None)
    )
    monkeypatch.setattr(CVRepository, "add", add)
    monkeypatch.setattr(CVRepository, "delete_row", lambda self, row: rows.pop(row.id))
    monkeypatch.setattr(UserRepository, "get_for_update", lambda self, user_id: state.locked.append(user_id))
    monkeypatch.setattr(
        SkillCategoryRepository,
        "list_for",
        lambda self, cv_id: [
            SkillCategory(id=CATEGORY_IDS.get(cv_id, 9), cv_id=cv_id, name="Backend", position=1)
        ],
    )
    state.session.flush = lambda: None
    app.dependency_overrides[get_db] = lambda: state.session
    yield state
    app.dependency_overrides.clear()


def as_user(user_id: int, permissions=frozenset()) -> TestClient:
    app.dependency_overrides[get_current_user] = lambda: actor("user", user_id, permissions=permissions)
    return TestClient(app)


def test_without_the_header_the_default_cv_is_used(world):
    data = as_user(ANA).get("/cvs/current").json()
    assert (data["id"], data["name"], data["is_default"]) == (str(MAIN), "Main", True)


def test_the_header_chooses_the_cv_to_read_and_write(world):
    client = as_user(ANA)
    assert client.get("/cvs/current", headers={HEADER: str(MOBILE)}).json()["id"] == str(MOBILE)
    assert client.patch("/cvs/current", headers={HEADER: str(MOBILE)}, json={"headline": "iOS"}).status_code == 200
    assert (world.rows[MOBILE].headline, world.rows[MAIN].headline) == ("iOS", "Main")
    categories = client.get("/cvs/current/skill-categories", headers={HEADER: str(MOBILE)}).json()
    assert [c["id"] for c in categories] == [CATEGORY_IDS[MOBILE]]


def test_the_export_and_its_settings_follow_the_chosen_cv(world):
    client = as_user(ANA)
    markdown = client.get("/cvs/current/export/markdown", headers={HEADER: str(MOBILE)}).json()["content"]
    assert "Mobile" in markdown.splitlines()[2]
    client.patch("/cvs/current/export/settings", headers={HEADER: str(MOBILE)}, json={"template_id": "modern"})
    assert (world.rows[MOBILE].preferred_template, world.rows[MAIN].preferred_template) == ("modern", None)


REQUESTS = [
    ("GET", "/cvs/current", None),
    ("PATCH", "/cvs/current", {"headline": "x"}),
    ("GET", "/cvs/current/experiences", None),
    ("GET", "/cvs/current/skill-categories", None),
    ("POST", "/cvs/current/skill-categories", {"name": "Data"}),
    ("GET", "/cvs/current/export", None),
    ("PATCH", "/cvs/current/export/settings", {"template_id": "modern"}),
    ("POST", "/cvs/current/export/ats", {"job_description": "x"}),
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
    """A route that forgets it would silently work on the default CV."""
    from aptum_api.core.dependencies import get_selected_cv_id
    from aptum_api.modules.cv_export.router import router as export
    from aptum_api.modules.cvs.router import router as current
    from aptum_api.modules.skill_categories.router import router as categories
    from aptum_api.modules.text_improvement.router import router as improvements

    for router in (current, export, categories, improvements):
        for route in router.routes:
            assert get_selected_cv_id in {d.call for d in route.dependant.dependencies}, route.path


def test_current_is_never_taken_as_a_cv_id(world):
    client = as_user(ANA)
    assert client.patch("/cvs/current", json={"headline": "Staff"}).json()["headline"] == "Staff"
    paths = list(app.openapi()["paths"])
    first_by_id = min(paths.index(path) for path in paths if path.startswith("/cvs/{cv_id}"))
    assert all(paths.index(path) < first_by_id for path in paths if path.startswith("/cvs/current"))


def test_a_user_lists_only_their_cvs_default_first(world):
    data = as_user(ANA).get("/cvs").json()
    assert [(p["id"], p["name"], p["is_default"]) for p in data] == [
        (str(MAIN), "Main", True),
        (str(MOBILE), "Mobile", False),
    ]
    assert set(data[0]) == {"id", "name", "is_default", "headline", "created_at"}


def test_create_needs_the_permission(world):
    assert as_user(ANA, set()).post("/cvs", json={"name": "AI"}).status_code == 403
    assert len(world.rows) == 3


def test_create_starts_empty_and_is_not_the_default(world):
    response = as_user(ANA, MANAGE).post("/cvs", json={"name": "  AI  "})
    assert response.status_code == 201
    assert (response.json()["name"], response.json()["is_default"]) == ("AI", False)
    created = world.rows[UUID(response.json()["id"])]
    assert created.user_id == ANA and created.experiences == [] and created.first_name is None
    assert world.locked == [ANA]


@pytest.mark.parametrize("name", ["mobile", " MOBILE ", "Móbile"])
def test_create_with_a_repeated_name_is_409(world, name):
    assert as_user(ANA, MANAGE).post("/cvs", json={"name": name}).status_code == 409


@pytest.mark.parametrize("name", ["", "   ", "x" * 61, None])
def test_create_with_a_bad_name_is_422(world, name):
    assert as_user(ANA, MANAGE).post("/cvs", json={"name": name}).status_code == 422


def test_another_users_cv_cannot_be_the_source(world):
    response = as_user(ANA, MANAGE).post("/cvs", json={"name": "AI", "source_cv_id": str(BRUNOS)})
    assert response.status_code == 404 and len(world.rows) == 3


def test_the_limit_counts_only_the_callers_cvs(world):
    client = as_user(ANA, MANAGE)
    for index in range(MAX_CVS_PER_USER - 2):
        assert client.post("/cvs", json={"name": f"P{index}"}).status_code == 201
    assert client.post("/cvs", json={"name": "One more"}).status_code == 409
    assert as_user(BRUNO, MANAGE).post("/cvs", json={"name": "AI"}).status_code == 201


def test_data_that_changes_during_the_creation_is_409(world):
    world.session.fail_commit = IntegrityError("INSERT", {}, Exception("duplicate"))
    assert as_user(ANA, MANAGE).post("/cvs", json={"name": "AI"}).status_code == 409
    assert world.session.rollbacks == 1


def test_rename_needs_no_permission_and_checks_the_others_names(world):
    client = as_user(ANA)
    assert client.patch(f"/cvs/{MOBILE}", json={"name": "MOBILE"}).json()["name"] == "MOBILE"
    assert client.patch(f"/cvs/{MOBILE}", json={"name": "main"}).status_code == 409


def test_set_default_moves_it(world):
    response = as_user(ANA).put(f"/cvs/{MOBILE}/default")
    assert response.status_code == 200 and response.json()["is_default"] is True
    assert (world.rows[MAIN].is_default, world.rows[BRUNOS].is_default) == (False, True)
    assert as_user(ANA).get("/cvs/current").json()["id"] == str(MOBILE)


def test_delete_keeps_the_default(world):
    client = as_user(ANA)
    assert client.delete(f"/cvs/{MAIN}").status_code == 409
    assert client.delete(f"/cvs/{MOBILE}").status_code == 204
    assert set(world.rows) == {MAIN, BRUNOS}


@pytest.mark.parametrize("cv_id", [BRUNOS, UNKNOWN])
def test_another_users_or_unknown_cv_is_404(world, cv_id):
    client = as_user(ANA, MANAGE)
    assert client.patch(f"/cvs/{cv_id}", json={"name": "X"}).status_code == 404
    assert client.put(f"/cvs/{cv_id}/default").status_code == 404
    assert client.delete(f"/cvs/{cv_id}").status_code == 404


def test_the_path_only_takes_a_uuid(world):
    client = as_user(ANA, MANAGE)
    assert client.patch("/cvs/70", json={"name": "X"}).status_code == 422
    assert client.put("/cvs/70/default").status_code == 422
    assert client.delete("/cvs/70").status_code == 422


def test_the_copy_is_complete_and_independent():
    source = base_cv(preferred_template="modern", target_role="Data analyst")
    for row in source.experiences:
        for index, function in enumerate(row.functions):
            function.id = index
    categories = {c.id: SkillCategory(id=c.id + 100, name=c.name) for c in CATEGORIES.values()}
    target = copy_cv(source, "Copy")
    copy_cv_rows(source, target, categories)

    assert (target.name, target.is_default, target.user_id) == ("Copy", False, source.user_id)
    assert (target.headline, target.preferred_template) == (source.headline, "modern")
    assert target.target_role == "Data analyst"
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
    owned = {"cvs"}
    while True:
        more = {
            table.name
            for table in Base.metadata.tables.values()
            if any(fk.column.table.name in owned and fk.ondelete == "CASCADE" for fk in table.foreign_keys)
        } - owned
        if not more:
            break
        owned |= more
    assert owned - {"cvs", "experience_skills"} == {model.__tablename__ for model in COPIED_MODELS}
