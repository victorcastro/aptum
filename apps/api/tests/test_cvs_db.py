"""Several CVs per account against a real, throwaway Postgres: the copy, the default swap and
the cascade. Skipped unless MIGRATION_TEST_DATABASE_URL is set (see tests/test_migrations.py, which
also explains how to start one). Never point it at real data."""

from datetime import date
from uuid import uuid4

import pytest
import sqlalchemy as sa
from factories import actor
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session
from test_migrations import URL, alembic, roles_sync, wipe

from aptum_api.core.dependencies import get_current_user, get_db
from aptum_api.main import app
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
from aptum_api.modules.roles.repository import RoleRepository
from aptum_api.modules.skill_categories.models import SkillCategory
from aptum_api.modules.skills.models import Skill
from aptum_api.modules.users.service import UserService

pytestmark = pytest.mark.skipif(not URL, reason="MIGRATION_TEST_DATABASE_URL not set")
HEADER = "X-Aptum-CV"


@pytest.fixture
def client():
    wipe()
    alembic("upgrade", "head")
    roles_sync()
    engine = sa.create_engine(URL)

    def db():
        with Session(engine, autoflush=False) as session:
            yield session

    with Session(engine, autoflush=False) as session:
        user, _ = UserService(session).add("synthetic@example.com", RoleRepository(session).get_by_name("user"), None)
        session.commit()
        user_id = user.id
        _seed_cv(session, session.query(CV).one())
    app.dependency_overrides[get_db] = db
    app.dependency_overrides[get_current_user] = lambda: actor(
        "user", user_id, permissions={"cv:manage_multiple"}
    )
    yield TestClient(app)
    app.dependency_overrides.clear()
    engine.dispose()


def _seed_cv(db: Session, cv: CV) -> None:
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


def _content(cv: dict) -> dict:
    """The CV without what makes each row unique."""
    drop = {"id", "is_default"}

    def clean(value):
        if isinstance(value, dict):
            return {k: clean(v) for k, v in value.items() if k not in drop}
        return [clean(v) for v in value] if isinstance(value, list) else value

    return clean({k: v for k, v in cv.items() if k != "name"})


def test_copy_edit_swap_and_delete(client):
    main = client.get("/cvs/current").json()
    created = client.post("/cvs", json={"name": "Mobile", "source_cv_id": main["id"]})
    assert created.status_code == 201, created.text
    copy_id = created.json()["id"]
    on_copy = {HEADER: str(copy_id)}

    copy = client.get("/cvs/current", headers=on_copy).json()
    assert copy["id"] == copy_id and _content(copy) == _content(main)
    assert copy["experiences"][0]["id"] != main["experiences"][0]["id"]
    [mine] = client.get("/cvs/current/skill-categories").json()
    [theirs] = client.get("/cvs/current/skill-categories", headers=on_copy).json()
    assert mine["name"] == theirs["name"] and mine["id"] != theirs["id"]
    grouped = client.get("/cvs/current/skills/grouped", headers=on_copy).json()["groups"]
    assert [(g["category"] or {}).get("id") for g in grouped] == [theirs["id"], None]

    experience = f"/cvs/current/experiences/{copy['experiences'][0]['id']}"
    assert client.patch(experience, json={"position": "Hacked"}).status_code == 404
    assert client.patch(experience, json={"position": "iOS Engineer"}, headers=on_copy).status_code == 200
    assert client.delete(f"/cvs/current/skill-categories/{theirs['id']}", headers=on_copy).status_code == 204
    assert client.get("/cvs/current").json() == main
    assert "iOS Engineer" in client.get("/cvs/current/export/markdown", headers=on_copy).json()["content"]
    assert "iOS Engineer" not in client.get("/cvs/current/export/markdown").json()["content"]
    assert client.get("/cvs/current/export", headers=on_copy).status_code == 200

    assert client.put(f"/cvs/{copy_id}/default").status_code == 200
    assert client.get("/cvs/current").json()["id"] == copy_id
    assert client.put(f"/cvs/{main['id']}/default").status_code == 200
    assert client.delete(f"/cvs/{main['id']}").status_code == 409

    assert client.delete(f"/cvs/{copy_id}").status_code == 204
    assert client.get("/cvs/current", headers=on_copy).status_code == 404
    assert client.get("/cvs/current").json() == main
    assert [p["id"] for p in client.get("/cvs").json()] == [main["id"]]


def test_a_new_cv_has_no_content(client):
    created = client.post("/cvs", json={"name": "Blank"}).json()
    blank = client.get("/cvs/current", headers={HEADER: str(created["id"])}).json()
    assert blank["experiences"] == [] and blank["first_name"] is None
    assert client.post("/cvs", json={"name": "blank"}).status_code == 409
    assert client.get("/cvs/current", headers={HEADER: str(uuid4())}).status_code == 404
