"""Backup of a user's CVs: the file, the rules to restore it and its endpoints. No database;
tests/modules/backup/test_backup_db.py restores for real."""

import json
from types import SimpleNamespace
from uuid import UUID

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError
from support.factories import CATEGORIES, FakeSession, actor, base_cv

from aptum_api.core.dependencies import get_current_user, get_db
from aptum_api.core.exceptions import (
    AptumError,
    ConflictError,
    ForbiddenError,
    NotFoundError,
)
from aptum_api.main import app
from aptum_api.modules.backup import policy, schemas
from aptum_api.modules.backup.schemas import BackupFile, RestoreChoice
from aptum_api.modules.backup.serialize import serialize_cv
from aptum_api.modules.cvs.duplicate import COPIED_MODELS
from aptum_api.modules.cvs.models import CV
from aptum_api.modules.cvs.repository import CVRepository
from aptum_api.modules.skill_categories.repository import SkillCategoryRepository

ANA, BRUNO = 7, 8
MANAGE = {"cv:manage_multiple"}


def _source(**fields) -> CV:
    cv = base_cv(available_immediately=False, work_preferences=[], **fields)
    for experience in cv.experiences:
        for index, function in enumerate(experience.functions):
            function.id = index
    return cv


def _file(*names: str, **fields) -> dict:
    categories = sorted(CATEGORIES.values(), key=lambda category: category.position)
    cvs = [serialize_cv(_source(), categories).model_dump(mode="json") for _ in names]
    for index, (cv, name) in enumerate(zip(cvs, names, strict=True)):
        cv.update(name=name, is_default=index == 0)
    return {
        "format": "aptum-backup",
        "format_version": 1,
        "exported_at": "2026-12-25T15:00:00Z",
        "api_version": "0.2.0",
        "profiles": cvs,
        **fields,
    }


def _id(number: int) -> UUID:
    return UUID(int=number)


def _mine(*names: str) -> list[SimpleNamespace]:
    return [SimpleNamespace(id=_id(i), name=name, is_default=i == 1) for i, name in enumerate(names, 1)]


def _add(index: int, name: str) -> RestoreChoice:
    return RestoreChoice(index=index, action="add", name=name)


def _replace(index: int, name: str, cv_id: int) -> RestoreChoice:
    return RestoreChoice(index=index, action="replace", name=name, replace_cv_id=_id(cv_id))


EXCLUDED = {
    "cvs": {"id", "user_id", "embedding", "created_at", "updated_at"},
    "skill_categories": {"id", "cv_id", "position"},
    "experiences": {"id", "cv_id", "employer_id", "client_id", "is_current", "created_at", "updated_at"},
    "experience_functions": {"id", "experience_id", "description"},
    "educations": {"id", "cv_id", "degree_id", "created_at", "updated_at"},
    "cv_languages": {"id", "cv_id"},
    "cv_skills": {"id", "cv_id", "skill_id", "category_id", "position"},
    "certifications": {"id", "cv_id", "created_at", "updated_at"},
    "projects": {"id", "cv_id", "position", "created_at", "updated_at"},
}
SCHEMAS = {
    "cvs": schemas.BackupCV,
    "skill_categories": schemas.BackupSkillGroup,
    "experiences": schemas.BackupExperience,
    "educations": schemas.BackupEducation,
    "cv_languages": schemas.BackupLanguage,
    "certifications": schemas.BackupCertification,
    "projects": schemas.BackupProject,
}


@pytest.mark.parametrize("model", [CV, *COPIED_MODELS], ids=lambda model: model.__tablename__)
def test_no_column_is_left_out_of_the_backup(model):
    """A new column goes in the file, or in EXCLUDED when it is an id, a date or a derived value.
    Functions and skills are lists of names in the file, and the order of the lists is the position."""
    table = model.__tablename__
    exported = set(SCHEMAS[table].model_fields) if table in SCHEMAS else set()
    assert {column.key for column in model.__table__.columns} - exported == EXCLUDED[table]


def test_the_file_has_hidden_entries_and_empty_groups_but_no_ids():
    source = _source()
    source.experiences[0].is_active = False
    source.links[0]["visible"] = False
    source.skills = [row for row in source.skills if row.category_id != CATEGORIES["Mobile"].id]
    data = serialize_cv(source, list(CATEGORIES.values())).model_dump(mode="json")

    assert len(data["experiences"]) == 4 and data["experiences"][0]["is_active"] is False
    assert data["links"][0]["visible"] is False
    assert {"name": "Mobile", "skills": []} in data["skill_groups"]
    assert "Excel" in data["other_skills"]
    assert data["experiences"][0]["start_date"] == "2023-01"
    assert data["experiences"][0]["skills"] == ["Python", "OpenAI API", "RAG"]
    assert data["experiences"][1]["client"]["name"] == "Contoso Bank"
    assert data["educations"][0]["degree"] == "BSc"
    text = json.dumps(data)
    assert '"id"' not in text and "_id\"" not in text.replace("credential_id", "")


def test_a_file_without_a_target_role_is_valid():
    data = _file("Main")
    del data["profiles"][0]["target_role"]
    assert BackupFile.model_validate(data).profiles[0].target_role is None


def _with(path: list, value) -> dict:
    data = _file("Main")
    target = data
    for key in path[:-1]:
        target = target[key]
    target[path[-1]] = value
    return data


EXPERIENCE = ["profiles", 0, "experiences", 0]


@pytest.mark.parametrize(
    "data",
    [
        {},
        _file("Main", format="other"),
        _file("Main", format_version=2),
        _file(),
        _file(*"123456"),
        _with(["profiles", 0, "role"], "admin"),
        _with(["profiles", 0, "name"], " "),
        _with(["profiles", 0, "first_name"], "x" * 121),
        _with(["profiles", 0, "based_in"], "XX"),
        _with(["profiles", 0, "other_skills"], ["!!!"]),
        _with(["profiles", 0, "links"], [{"kind": "other", "url": "javascript:alert(1)"}]),
        _with([*EXPERIENCE, "position"], "x" * 256),
        _with([*EXPERIENCE, "end_date"], "2000-01"),
        _with(["profiles", 0, "languages", 1, "language_code"], "es"),
        _with(["profiles", 0, "skill_groups"], [{"name": "A", "skills": []}, {"name": "A", "skills": []}]),
    ],
)
def test_a_file_that_is_not_a_valid_backup_is_rejected(data):
    with pytest.raises(ValidationError):
        BackupFile.model_validate(data)


def test_choices_follow_the_rules_of_the_account():
    user = actor(permissions=MANAGE)
    mine = _mine("Main", "Mobile")
    policy.check_choices(user, [_add(0, "Data"), _replace(1, "Mobile", 2)], 2, mine)
    policy.check_choices(user, [_replace(0, "Mobile", 1), _replace(1, "Main", 2)], 2, mine)
    for choices, error in [
        ([_add(0, "mobile")], ConflictError),
        ([_add(0, "A"), _add(1, "a")], ConflictError),
        ([_add(0, "A"), _add(0, "B")], AptumError),
        ([_add(2, "A")], AptumError),
        ([_replace(0, "A", 1), _replace(1, "B", 1)], AptumError),
        ([_replace(0, "A", 99)], NotFoundError),
    ]:
        with pytest.raises(error):
            policy.check_choices(user, choices, 2, mine)


def test_the_limit_counts_what_the_account_ends_up_with():
    user = actor(permissions=MANAGE)
    mine = _mine("A", "B", "C", "D")
    policy.check_choices(user, [_add(0, "E"), _replace(1, "F", 1)], 2, mine)
    with pytest.raises(ConflictError):
        policy.check_choices(user, [_add(0, "E"), _add(1, "F")], 2, mine)


def test_only_adding_needs_the_permission():
    user = actor(permissions=set())
    policy.check_choices(user, [_replace(0, "New", 1)], 1, _mine("Main"))
    with pytest.raises(ForbiddenError):
        policy.check_choices(user, [_add(0, "New")], 1, _mine("Main"))


def _suggest(names, mine, **options):
    in_file = BackupFile.model_validate(_file(*names)).profiles
    options = {"empty": None, "can_add": True, **options}
    return [(s.action, s.name, s.cv_id) for s in policy.suggest(in_file, mine, **options)]


def test_suggestions_never_delete_data():
    assert _suggest(["Main", "Data"], _mine("main")) == [("add", "Main (2)", None), ("add", "Data", None)]
    assert _suggest(["X", "Y"], _mine(*"ABCD")) == [("add", "X", None), ("skip", "Y", None)]
    assert _suggest(["X"], _mine("A"), can_add=False) == [("skip", "X", None)]


def test_five_cvs_fit_in_a_new_account():
    mine = _mine("Developer")
    suggestions = _suggest("ABCDE", mine, empty=mine[0])
    assert suggestions[0] == ("replace", "A", _id(1))
    assert [action for action, _, _ in suggestions[1:]] == ["add"] * 4


def test_the_empty_default_cv_is_used_next_to_the_sample_one():
    mine = _mine("Developer", "Sample")
    assert _suggest(["Sample", "Developer"], mine, empty=mine[0]) == [
        ("replace", "Sample (2)", _id(1)),
        ("add", "Developer", None),
    ]


def test_a_free_name_fits_in_the_column():
    name = "x" * 60
    assert policy.free_name(name, [name, "x" * 56 + " (2)"]) == "x" * 56 + " (3)"


@pytest.fixture
def client(monkeypatch):
    cvs = {ANA: _source(), BRUNO: _source()}
    monkeypatch.setattr(CVRepository, "list_by_user", lambda self, user_id: [cvs[user_id]])
    monkeypatch.setattr(
        SkillCategoryRepository, "list_for", lambda self, _: sorted(CATEGORIES.values(), key=lambda c: c.position)
    )
    app.dependency_overrides[get_db] = lambda: FakeSession()
    app.dependency_overrides[get_current_user] = lambda: actor("user", ANA)
    yield SimpleNamespace(http=TestClient(app), mine=str(cvs[ANA].id), theirs=str(cvs[BRUNO].id))
    app.dependency_overrides.clear()


def test_export_gives_only_the_callers_cvs(client):
    response = client.http.post("/backup/export", json={"cv_ids": [client.mine]})
    assert response.status_code == 200, response.text
    data = response.json()
    assert (data["format"], data["format_version"], len(data["profiles"])) == ("aptum-backup", 1, 1)
    assert BackupFile.model_validate(data).model_dump(mode="json") == data
    assert f"u{ANA}@example.com" not in response.text and "password" not in response.text
    for ids, status in [([client.theirs], 404), ([client.mine, client.theirs], 404), ([], 422)]:
        assert client.http.post("/backup/export", json={"cv_ids": ids}).status_code == status


@pytest.mark.parametrize(
    "choice",
    [
        {"index": 0, "action": "replace", "name": "A"},
        {"index": 0, "action": "add", "name": "A", "replace_cv_id": str(_id(1))},
        {"index": -1, "action": "add", "name": "A"},
        {"index": 0, "action": "delete", "name": "A"},
    ],
)
def test_a_bad_choice_is_422(client, choice):
    body = {"backup": _file("Main"), "cvs": [choice]}
    assert client.http.post("/backup/restore", json=body).status_code == 422
