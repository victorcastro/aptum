from factories import cv_skill

from aptum_api.modules.cvs.service import group_skills
from aptum_api.modules.skill_categories.models import SkillCategory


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
