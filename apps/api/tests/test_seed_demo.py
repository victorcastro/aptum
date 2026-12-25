"""The demo seeder against a real, throwaway Postgres. Skipped unless MIGRATION_TEST_DATABASE_URL
is set (see tests/test_migrations.py, which also explains how to start one)."""

import sys
from collections import Counter

import pytest
import sqlalchemy as sa
from sqlalchemy.orm import Session
from test_migrations import URL, _run, alembic, wipe

from aptum_api.db.demo_cvs import DEMO_CVS, EXTRA_PROFILES
from aptum_api.db.seed_demo import DEMO_PASSWORD
from aptum_api.modules.auth.passwords import verify_password
from aptum_api.modules.companies.models import Company
from aptum_api.modules.cv.pdf import render_cv_pdf
from aptum_api.modules.profile.models import Experience, Profile
from aptum_api.modules.profile.schemas import ProfileRead
from aptum_api.modules.users.models import User

pytestmark = pytest.mark.skipif(not URL, reason="MIGRATION_TEST_DATABASE_URL not set")


def seed(*args: str) -> None:
    _run(sys.executable, "-m", "aptum_api.db.seed_demo", *args)


def snapshot(db: Session) -> dict:
    db.expire_all()
    emails = {user.id: user.email for user in db.query(User)}
    return {
        (emails[p.user_id], p.name): (
            p.headline,
            sorted((e.position, e.is_active, len(e.functions), len(e.skills)) for e in p.experiences),
            len(p.educations),
            sorted((s.skill.name, s.category.name if s.category else None) for s in p.skills),
            len(p.languages),
            len(p.certifications),
            len(p.projects),
        )
        for p in db.query(Profile)
    }


def test_every_role_has_a_cv_and_the_seeder_can_run_again():
    wipe()
    alembic("upgrade", "head")
    seed()
    engine = sa.create_engine(URL)
    with Session(engine) as db:
        roles = {user.email: user.role_name for user in db.query(User)}
        assert set(roles.values()) == {"user", "moderator", "admin", "catalog_editor"}
        assert set(roles) == {*DEMO_CVS, *EXTRA_PROFILES}
        for profile in db.query(Profile):
            assert profile.experiences and profile.educations and profile.skills and profile.languages
            ProfileRead.model_validate(profile)
            assert render_cv_pdf(profile).startswith(b"%PDF")
        assert all(verify_password(user.password_hash, DEMO_PASSWORD) for user in db.query(User))
        profiles = Counter(profile.user_id for profile in db.query(Profile))
        assert {user.email: profiles[user.id] for user in db.query(User)} == {
            "inactive@aptum.test": 1,
            "candidate@aptum.test": 2,
            "user@aptum.test": 3,
            "moderator@aptum.test": 1,
            "editor@aptum.test": 1,
            "admin@aptum.test": 2,
        }
        assert db.query(Company).filter(Company.industry_id.is_(None)).count() == 0

        first = snapshot(db)
        db.query(Experience).filter(Experience.position == "Data Quality Lead").one().position = "Edited"
        db.commit()
        edited = snapshot(db)
        db.commit()
        seed()
        assert snapshot(db) == edited != first
        db.commit()
        seed("--reset")
        assert snapshot(db) == first
    engine.dispose()
