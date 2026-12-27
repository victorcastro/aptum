from datetime import date

from support.factories import base_cv, experience

from aptum_api.modules.cv_export.ats.years import (
    merged_months,
    years_of_experience,
)

TODAY = date(2026, 10, 1)


def test_months_are_inclusive():
    assert merged_months([(date(2023, 1, 1), date(2023, 12, 1))]) == 12


def test_overlapping_periods_count_once():
    periods = [(date(2020, 1, 1), date(2021, 12, 1)), (date(2021, 1, 1), date(2022, 12, 1))]
    assert merged_months(periods) == 36


def test_nested_and_adjacent_periods():
    periods = [
        (date(2018, 1, 1), date(2020, 12, 1)),
        (date(2019, 3, 1), date(2019, 6, 1)),
        (date(2021, 1, 1), date(2021, 6, 1)),
        (date(2023, 1, 1), date(2023, 1, 1)),
    ]
    assert merged_months(periods) == 36 + 6 + 1


def test_cv_total_and_per_area_with_current_role():
    cv = base_cv()
    for exp, area in zip(cv.experiences, ["ai", "backend", "frontend_mobile", None], strict=True):
        exp.area = area
    years = years_of_experience(cv.experiences, TODAY)
    assert years.total_months == 177 and years.total == 14
    assert years.by_area == {"backend": 3, "frontend_mobile": 3, "ai": 3}


def test_fullstack_counts_for_backend_and_frontend_web():
    fullstack = experience("Dev", "A", date(2020, 1, 1), date(2021, 12, 1), [], area="fullstack")
    backend = experience("Dev", "B", date(2022, 1, 1), date(2022, 12, 1), [], area="backend")
    years = years_of_experience([fullstack, backend], TODAY)
    assert years.by_area == {"backend": 3, "frontend_web": 2, "fullstack": 2}


def test_inactive_experiences_are_ignored():
    active = experience("Dev", "A", date(2020, 1, 1), date(2021, 12, 1), [])
    hidden = experience("Dev", "B", date(2010, 1, 1), date(2019, 12, 1), [], is_active=False)
    assert years_of_experience([active, hidden], TODAY).total == 2
