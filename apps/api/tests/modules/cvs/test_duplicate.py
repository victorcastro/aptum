"""The copy of a CV: complete, and independent from the original. No database."""

from datetime import date

from support.factories import CATEGORIES, base_cv

from aptum_api.db.base import Base
from aptum_api.modules.cvs.duplicate import COPIED_MODELS, copy_cv, copy_cv_rows
from aptum_api.modules.skill_categories.models import SkillCategory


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
