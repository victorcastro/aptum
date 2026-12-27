from datetime import date

from support.factories import base_cv

from aptum_api.modules.commons.models import Degree
from aptum_api.modules.cv_export.ats.pipeline import generate_ats_cv
from aptum_api.modules.cvs.checks import duplicate_educations, is_empty_cv
from aptum_api.modules.cvs.models import CV, Education, Project

TODAY = date(2026, 10, 1)


def test_an_empty_cv_may_have_a_name_and_a_target_role():
    assert is_empty_cv(CV(first_name="Rosa", target_role="Data analyst", headline="  ", links=[]))
    assert not is_empty_cv(CV(based_in="PE"))
    assert not is_empty_cv(CV(projects=[Project(name="Tablero")]))


def _codes(result) -> list[str]:
    return [w.code for w in result.warnings]


def test_duplicate_education_detection():
    def degree(name: str) -> Degree:
        return Degree(name=name, level="Undergraduate", rank=1)

    a = Education(institution="Lakeside University", degree=degree("BSc"), field_of_study="Computer Science", is_active=True)
    b = Education(institution="lakeside  university", degree=degree("Bachelor of Science in Computer Science"), is_active=True)
    c = Education(institution="Lakeside University", degree=degree("MBA"), is_active=True)
    b.degree, b.field_of_study = degree("BSc"), "Computer Science and Engineering"
    found = duplicate_educations([a, b, c])
    assert len(found) == 1 and found[0].institution == "Lakeside University"

    cv = base_cv()
    cv.educations.append(b)
    assert "duplicate_education" in _codes(generate_ats_cv(cv, today=TODAY))
