from types import SimpleNamespace

import pytest
from support.factories import FakeSession, cv_skill

from aptum_api.core.exceptions import AptumError, NotFoundError
from aptum_api.modules.cvs.models import CVSkill
from aptum_api.modules.cvs.schemas import (
    CVSkillCreate,
    CVSkillOrder,
    CVSkillUpdate,
)
from aptum_api.modules.cvs.service import CVService, group_skills
from aptum_api.modules.skill_categories.models import SkillCategory

MY_CV = 1
OTHER_CV = 2


class _FakeRepo:
    def __init__(self, cv):
        self.cv = cv
        self.saved: dict = {}

    def find_selected(self, user_id, cv_id):
        return self.cv

    def add_row(self, model, cv, **fields):
        self.saved = fields
        return fields

    def get_row(self, model, cv, row_id):
        return SimpleNamespace(cv_id=cv.id, category_id=None, skill=SimpleNamespace(name="LangChain"))

    def update_row(self, row, **fields):
        self.saved = fields
        return fields


def _service() -> CVService:
    service = CVService.__new__(CVService)
    service.db = FakeSession()
    service.cv_id = None
    service.repository = _FakeRepo(SimpleNamespace(id=MY_CV, skills=[], languages=[]))
    service.skills = SimpleNamespace(get=lambda skill_id: SimpleNamespace(id=skill_id, name="FastAPI"))
    owners = {2: MY_CV, 4: MY_CV, 8: OTHER_CV}
    service.categories = SimpleNamespace(
        get_owned=lambda cv_id, category_id: (
            SimpleNamespace(id=category_id) if owners.get(category_id) == cv_id else None
        )
    )
    return service


def test_new_skill_without_category_goes_to_other():
    service = _service()
    service.add_row(1, CVSkill, CVSkillCreate(skill_id=7))
    assert service.repository.saved["category_id"] is None


def test_new_skill_keeps_the_category_sent():
    service = _service()
    service.add_row(1, CVSkill, CVSkillCreate(skill_id=7, category_id=4))
    assert service.repository.saved["category_id"] == 4


@pytest.mark.parametrize("category_id", [99, 8])
def test_unknown_or_another_users_category_is_404_on_create_and_update(category_id):
    service = _service()
    with pytest.raises(NotFoundError, match="Skill category not found"):
        service.add_row(1, CVSkill, CVSkillCreate(skill_id=7, category_id=category_id))
    with pytest.raises(NotFoundError, match="Skill category not found"):
        service.update_row(1, CVSkill, 3, CVSkillUpdate(category_id=category_id))


def test_update_null_category_moves_to_other_and_omitted_keeps():
    service = _service()
    service.update_row(1, CVSkill, 3, CVSkillUpdate(category_id=None))
    assert service.repository.saved["category_id"] is None

    service.update_row(1, CVSkill, 3, CVSkillUpdate())
    assert "category_id" not in service.repository.saved


def test_new_skill_goes_to_the_end_of_its_category():
    service = _service()
    service.repository.cv.skills = [
        SimpleNamespace(skill_id=1, category_id=4, position=3),
        SimpleNamespace(skill_id=2, category_id=4, position=1),
        SimpleNamespace(skill_id=3, category_id=None, position=9),
    ]
    service.add_row(1, CVSkill, CVSkillCreate(skill_id=7, category_id=4))
    assert service.repository.saved["position"] == 4
    service.add_row(1, CVSkill, CVSkillCreate(skill_id=8, category_id=2))
    assert service.repository.saved["position"] == 1


def test_moving_to_another_category_goes_to_its_end_and_same_category_keeps_position():
    service = _service()
    service.repository.cv.skills = [SimpleNamespace(category_id=4, position=2)]
    service.update_row(1, CVSkill, 3, CVSkillUpdate(category_id=4))
    assert service.repository.saved["position"] == 3

    service.update_row(1, CVSkill, 3, CVSkillUpdate(category_id=None))
    assert "position" not in service.repository.saved


def _skills(*items):
    return [SimpleNamespace(id=i, category_id=c, position=0) for i, c in items]


def test_reorder_skills_numbers_the_category_from_one():
    service = _service()
    rows = _skills((1, 4), (2, 4), (3, 4), (4, None))
    service.repository.cv.skills = rows
    service.list_skills_grouped = lambda user_id: "grouped"

    assert service.reorder_skills(1, CVSkillOrder(category_id=4, ids=[3, 1, 2])) == "grouped"
    assert [row.position for row in rows] == [2, 3, 1, 0]


@pytest.mark.parametrize("ids", [[1, 2], [1, 2, 3, 3], [1, 2, 9], [1, 2, 4]])
def test_reorder_skills_needs_every_skill_of_the_category_once(ids):
    service = _service()
    service.repository.cv.skills = _skills((1, 4), (2, 4), (3, 4), (4, None))
    with pytest.raises(AptumError, match="every skill of the category"):
        service.reorder_skills(1, CVSkillOrder(category_id=4, ids=ids))


def test_reorder_skills_of_an_unknown_category_is_404():
    service = _service()
    with pytest.raises(NotFoundError, match="Skill category not found"):
        service.reorder_skills(1, CVSkillOrder(category_id=8, ids=[1]))


def test_groups_follow_cv_category_order_skip_empty_ones_and_sort_skills_by_position():
    rows = [
        cv_skill("FastAPI", category="Backend", position=3),
        cv_skill("LangChain", category="LLMs & AI"),
        cv_skill("Terraform", category="Cloud & DevOps"),
        cv_skill("django", category="Backend", position=1),
        cv_skill("Celery", category="Backend", position=2),
    ]
    result = group_skills(rows)

    assert result.total == 5
    assert [g.category.name for g in result.groups] == ["LLMs & AI", "Backend", "Cloud & DevOps"]
    assert [s.name for s in result.groups[1].skills] == ["django", "Celery", "FastAPI"]


def test_groups_follow_category_position_not_name_or_id():
    custom = SkillCategory(id=99, cv_id=1, name="Data", position=0)
    result = group_skills([cv_skill("FastAPI", category="Backend"), cv_skill("Pandas", category=custom)])

    assert [(g.category.id, g.category.name) for g in result.groups] == [(99, "Data"), (2, "Backend")]


def test_skills_without_a_category_are_the_last_group_with_a_null_category():
    first = SkillCategory(id=99, cv_id=1, name="Data", position=0)
    result = group_skills(
        [cv_skill("Excel", category="Other", position=2), cv_skill("Pandas", category=first), cv_skill("Cobol", position=1)]
    )

    assert [g.category.name if g.category else None for g in result.groups] == ["Data", None]
    assert [s.name for s in result.groups[-1].skills] == ["Cobol", "Excel"]
    assert result.model_dump()["groups"][-1]["category"] is None


def test_item_exposes_both_ids_and_flat_fields():
    row = cv_skill("FastAPI", category="Backend")
    item = group_skills([row]).groups[0].skills[0]

    assert item.model_dump() == {
        "id": row.id,
        "skill_id": row.skill_id,
        "name": "FastAPI",
    }
    assert item.id != item.skill_id


def test_no_skills_gives_an_empty_response():
    assert group_skills([]).model_dump() == {"total": 0, "groups": []}
