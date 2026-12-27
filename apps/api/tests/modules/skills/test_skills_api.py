"""The shared catalog of skills and its moderation. Stubbed repositories."""

import pytest
from sqlalchemy.exc import IntegrityError
from support.api import as_role, unique_violation

from aptum_api.modules.skills.models import Skill
from aptum_api.modules.skills.repository import SkillRepository


@pytest.fixture
def skills(monkeypatch):
    rows = {1: Skill(id=1, name="React", slug="react"), 2: Skill(id=2, name="ReactJS", slug="reactjs")}
    monkeypatch.setattr(SkillRepository, "get", lambda self, skill_id: rows.get(skill_id))
    monkeypatch.setattr(
        SkillRepository, "get_by_slug", lambda self, slug: next((s for s in rows.values() if s.slug == slug), None)
    )

    def update(self, skill, **fields):
        for key, value in fields.items():
            setattr(skill, key, value)
        return skill

    monkeypatch.setattr(SkillRepository, "update", update)
    return rows


def test_any_user_lists_the_skill_catalog_without_a_query(state, monkeypatch):
    pages = []
    rows = [Skill(id=1, name="React", slug="react")]
    monkeypatch.setattr(SkillRepository, "list_page", lambda self, limit, offset: pages.append((limit, offset)) or rows)
    response = as_role("user").get("/skills", params={"offset": 100})
    assert response.status_code == 200
    assert response.json() == [{"id": 1, "name": "React", "slug": "react"}]
    assert pages == [(100, 100)]


def test_moderator_renames_a_skill_and_slug_follows(state, skills):
    response = as_role("moderator").patch("/skills/2", json={"name": " React Native "})
    assert response.status_code == 200
    assert response.json() == {"id": 2, "name": "React Native", "slug": "react-native"}
    [entry] = state.audit
    assert entry.action == "skill.update"
    assert entry.changes == {
        "name": {"before": "ReactJS", "after": "React Native"},
        "slug": {"before": "reactjs", "after": "react-native"},
    }


@pytest.mark.parametrize("name", ["react", "REACT", "Réact"])
def test_skill_rename_clashing_with_another_normalized_name_is_409(state, skills, name):
    response = as_role("moderator").patch("/skills/2", json={"name": name})
    assert response.status_code == 409
    assert state.audit == []


def test_skill_rename_to_its_own_name_in_other_case_is_allowed(state, skills):
    assert as_role("moderator").patch("/skills/1", json={"name": "REACT"}).status_code == 200


def test_skill_rename_commits_once_with_its_audit_entry(state, skills):
    as_role("moderator").patch("/skills/2", json={"name": "Vue"})
    assert state.session.commits == 1 and len(state.audit) == 1


def test_concurrent_skill_rename_to_the_same_slug_is_409(state, skills):
    state.session.fail_commit = IntegrityError("UPDATE skills", {}, Exception("unique"))
    assert as_role("moderator").patch("/skills/2", json={"name": "Vue"}).status_code == 409
    assert state.session.rollbacks == 1


@pytest.mark.parametrize(
    ("body", "status"), [({"name": "!!!"}, 400), ({"name": None}, 422), ({}, 422), ({"category": "Backend"}, 422)]
)
def test_skill_rename_validation(state, skills, body, status):
    assert as_role("moderator").patch("/skills/1", json=body).status_code == status


def test_unknown_skill_is_404(state, skills):
    assert as_role("moderator").patch("/skills/99", json={"name": "Vue"}).status_code == 404


def test_users_cannot_moderate_skills(state, skills):
    assert as_role("user").patch("/skills/1", json={"name": "Vue"}).status_code == 403


def test_skill_created_meanwhile_by_someone_else_is_returned(state, monkeypatch):
    theirs = Skill(id=9, name="Vue", slug="vue")
    lookups = iter([None, theirs])
    monkeypatch.setattr(SkillRepository, "get_by_slug", lambda self, slug: next(lookups))
    monkeypatch.setattr(SkillRepository, "create", lambda self, **fields: Skill(**fields))
    state.session.fail_commit = unique_violation()
    response = as_role("user").post("/skills", json={"name": "Vue"})
    assert response.status_code == 201 and response.json()["id"] == 9
    assert state.session.rollbacks == 1
