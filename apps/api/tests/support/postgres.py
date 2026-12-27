"""A real, throwaway Postgres with pgvector, for the tests with the `postgres` marker. They are skipped unless
MIGRATION_TEST_DATABASE_URL is set.

    docker run -d --rm --name aptum-pg-test -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=aptum \
        -p 55432:5432 pgvector/pgvector:pg18
    MIGRATION_TEST_DATABASE_URL=postgresql+psycopg://postgres:postgres@localhost:55432/aptum uv run pytest

The database is wiped (its `public` schema dropped) at the start: never point this at real data.
"""

import os
import subprocess
import sys
from datetime import date
from pathlib import Path

import sqlalchemy as sa
from sqlalchemy.orm import Session

from aptum_api.modules.companies.models import Company
from aptum_api.modules.cvs.models import (
    CV,
    Certification,
    CVLanguage,
    CVSkill,
    Education,
    Experience,
    ExperienceFunction,
    Project,
)
from aptum_api.modules.skill_categories.models import SkillCategory
from aptum_api.modules.skills.models import Skill

URL = os.environ.get("MIGRATION_TEST_DATABASE_URL")
ROOT = Path(__file__).resolve().parents[2]


def run(*command: str, stdin: str | None = None) -> str:
    env = {**os.environ, "DATABASE_URL": URL}
    return subprocess.run(command, cwd=ROOT, env=env, check=True, capture_output=True, text=True, input=stdin).stdout


def alembic(*args: str) -> None:
    run("alembic", *args)


def roles_sync() -> None:
    run(sys.executable, "-m", "aptum_api.modules.roles.sync")


def wipe() -> None:
    """Drops everything, whatever an earlier run left."""
    engine = sa.create_engine(URL)
    with engine.begin() as conn:
        conn.execute(sa.text("DROP SCHEMA public CASCADE"))
        conn.execute(sa.text("CREATE SCHEMA public"))
    engine.dispose()


def seed_cv(db: Session, cv: CV) -> None:
    acme = Company(name="Acme", normalized_name="acme", is_consultancy=False)
    python, swift = Skill(name="Python", slug="python"), Skill(name="Swift", slug="swift")
    backend = SkillCategory(cv_id=cv.id, name="Backend", position=1)
    db.add_all([acme, python, swift, backend])
    db.flush()
    degree_id = db.scalar(sa.text("SELECT min(id) FROM degrees"))
    cv.first_name, cv.last_name, cv.headline = "Alex", "Rivera", "Engineer"
    cv.links = [{"kind": "github", "label": None, "url": "https://github.com/example", "visible": True}]
    cv.embedding = [0.5] * 1536
    cv.experiences = [
        Experience(
            position="Engineer",
            employer_id=acme.id,
            start_date=date(2020, 1, 1),
            is_current=True,
            functions=[ExperienceFunction(description="Built A."), ExperienceFunction(description="Built B.")],
            skills=[python],
        )
    ]
    cv.educations = [Education(institution="Uni", degree_id=degree_id)]
    cv.languages = [CVLanguage(language_code="en", proficiency="C1")]
    cv.certifications = [Certification(name="Cert", issuing_organization="Org")]
    cv.projects = [Project(name="CLI")]
    cv.skills = [
        CVSkill(skill_id=python.id, category_id=backend.id, position=1),
        CVSkill(skill_id=swift.id, position=1),
    ]
    db.commit()
