import logging
from concurrent.futures import ThreadPoolExecutor
from threading import Event

import pytest
import sqlalchemy as sa
from cv_review_model import ReviewModel
from factories import actor
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session
from test_migrations import URL, alembic, roles_sync, wipe

from aptum_api.ai.providers import ProviderError
from aptum_api.common.enums import AiProvider
from aptum_api.core.dependencies import get_current_user, get_db
from aptum_api.main import app
from aptum_api.modules.ai_settings.schemas import AiCredentials
from aptum_api.modules.ai_settings.service import AiSettingsService
from aptum_api.modules.cv_import.store import imports
from aptum_api.modules.cv_review import service
from aptum_api.modules.cv_review.store import analyses, role_requirements
from aptum_api.modules.cvs.models import CV
from aptum_api.modules.roles.repository import RoleRepository
from aptum_api.modules.text_improvement.store import improvements
from aptum_api.modules.users.service import UserService

pytestmark = pytest.mark.skipif(not URL, reason="MIGRATION_TEST_DATABASE_URL not set")
REVIEW = "/cvs/current/review"
ANALYSIS = f"{REVIEW}/analysis"
KEY = "sk-synthetic-secret"
SUMMARY = "Vendedora con trato directo al cliente, manejo de caja y orden del almacén en tiendas de ropa."


@pytest.fixture(scope="module")
def engine():
    wipe()
    alembic("upgrade", "head")
    roles_sync()
    engine = sa.create_engine(URL, hide_parameters=True)
    yield engine
    engine.dispose()


@pytest.fixture
def users(engine):
    with Session(engine, autoflush=False) as session:
        session.execute(sa.text("DELETE FROM cvs"))
        session.execute(sa.text("DELETE FROM users"))
        role = RoleRepository(session).get_by_name("user")
        ids = [UserService(session).add(f"{name}@example.com", role, None)[0].id for name in ("rosa", "luis")]
        session.query(CV).filter(CV.user_id == ids[0]).update({
            CV.target_role: "Supervisora de tienda", CV.summary: SUMMARY, CV.headline: "Vendedora",
        })  # fmt: skip
        session.commit()
        return ids


@pytest.fixture
def client(engine, users, monkeypatch):
    def db():
        with Session(engine, autoflush=False) as session:
            yield session

    credentials = AiCredentials(provider=AiProvider.openai, model="synthetic", api_key=KEY)
    monkeypatch.setattr(AiSettingsService, "credentials", lambda self, user_id: credentials)
    app.dependency_overrides[get_db] = db
    sign_in(users[0])
    yield TestClient(app, raise_server_exceptions=False)
    app.dependency_overrides.clear()
    analyses.clear()
    role_requirements.clear()


@pytest.fixture
def model(monkeypatch):
    fake = ReviewModel()

    def build(provider, model, api_key):
        assert (provider, model, api_key) == (AiProvider.openai, "synthetic", KEY)
        return fake

    monkeypatch.setattr(service, "ProviderModel", build)
    return fake


def sign_in(user_id):
    app.dependency_overrides[get_current_user] = lambda: actor("user", user_id)


def analyse(client, **options):
    return client.post(ANALYSIS, json={"language": "es"}, **options)


def rows(engine):
    with engine.connect() as connection:
        names = sa.inspect(connection).get_table_names()
        return {name: connection.execute(sa.text(f'SELECT count(*) FROM "{name}"')).scalar() for name in names}


def test_the_review_needs_no_ai_and_saves_nothing(client, engine, monkeypatch):
    monkeypatch.setattr(AiSettingsService, "credentials", lambda self, user_id: None)
    before = client.get("/cvs/current").json(), rows(engine)
    review = client.get(REVIEW)
    assert review.status_code == 200, review.text
    body = review.json()
    assert 0 < body["score"] < 50 and body["level"] == "needs_work"
    assert (body["target_role"], body["suggested_target_role"]) == ("Supervisora de tienda", "Vendedora")
    assert [item["code"] for item in body["categories"]] == ["evidence", "presentation", "background", "clarity"]
    assert (client.get("/cvs/current").json(), rows(engine)) == before


def test_a_saved_job_counts(client):
    before = client.get(REVIEW).json()
    company = client.post("/companies", json={"name": "Tienda Ejemplo"}).json()
    created = client.post("/cvs/current/experiences", json={
        "position": "Vendedora", "employer_id": company["id"], "start_date": "2023-02",
        "functions": ["Atiendo a 40 clientes al día.", "Cuadro la caja al cierre y ordeno el almacén cada semana con mi equipo."],
    })  # fmt: skip
    assert created.status_code == 201, created.text
    after = client.get(REVIEW).json()
    assert after["score"] >= before["score"] + 30
    assert after["categories"][0]["score"] == 100


def test_an_analysis_uses_no_connection_and_leaves_nothing(client, model, engine, caplog):
    caplog.set_level(logging.DEBUG)
    before = client.get("/cvs/current").json(), rows(engine), client.get(REVIEW).json()
    in_use = []
    model.on_call = lambda name: in_use.append(engine.pool.checkedout())
    response = analyse(client)
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["review"] == before[2] and body["failed_sections"] == []
    assert model.calls == ["requirements", "presentation", "conclusion"] and in_use == [0, 0, 0]
    assert len(analyses) == 0
    assert (client.get("/cvs/current").json(), rows(engine), client.get(REVIEW).json()) == before
    for secret in (KEY, "Supervisora", "almacén"):
        assert secret not in caplog.text
    assert analyse(client).status_code == 200 and model.calls.count("requirements") == 1


def test_what_an_analysis_needs(client, model, monkeypatch):
    client.patch("/cvs/current", json={"target_role": None})
    response = analyse(client)
    assert response.status_code == 400 and "role you want" in response.json()["detail"]
    client.patch("/cvs/current", json={"target_role": "Cajera", "summary": None, "headline": None})
    assert client.get(REVIEW).json()["score"] is None
    response = analyse(client)
    assert response.status_code == 400 and "empty" in response.json()["detail"]
    client.patch("/cvs/current", json={"summary": SUMMARY})
    assert client.post(ANALYSIS, json={"language": "fr"}).status_code == 422
    monkeypatch.setattr(AiSettingsService, "credentials", lambda self, user_id: None)
    response = analyse(client)
    assert response.status_code == 400 and "Settings" in response.json()["detail"]
    assert model.calls == [] and len(analyses) == 0


def test_only_the_owner_reaches_a_cv(client, model, users, engine):
    with Session(engine) as session:
        session.add(CV(user_id=users[0], name="Other", is_default=False, target_role="Cajera"))
        session.commit()
        other = str(session.scalar(sa.select(CV.id).where(CV.name == "Other")))
        theirs = str(session.scalar(sa.select(CV.id).where(CV.user_id == users[1])))
    assert client.get(REVIEW, headers={"X-Aptum-CV": other}).json()["target_role"] == "Cajera"
    assert client.get(REVIEW, headers={"X-Aptum-CV": theirs}).status_code == 404
    assert analyse(client, headers={"X-Aptum-CV": theirs}).status_code == 404
    app.dependency_overrides.pop(get_current_user)
    assert client.get(REVIEW).status_code in (401, 403)
    assert analyse(client).status_code in (401, 403) and client.delete(ANALYSIS).status_code in (401, 403)
    assert model.calls == []


def test_a_failure_leaves_nothing(client, model):
    model.answers["requirements"] = ProviderError("No credit left")
    response = analyse(client)
    assert (response.status_code, response.json()["detail"]) == (400, "No credit left")
    model.answers["requirements"] = RuntimeError("unexpected")
    assert analyse(client).status_code == 500
    assert len(analyses) == 0


class Pause:
    def __init__(self, model):
        self.reached, self.finish = Event(), Event()
        model.on_call = self

    def __call__(self, name):
        if not self.reached.is_set():
            self.reached.set()
            assert self.finish.wait(10)


def test_an_analysis_can_be_cancelled_only_by_its_user(client, model, users):
    assert client.delete(ANALYSIS).status_code == 204
    pause = Pause(model)
    with ThreadPoolExecutor(1) as pool:
        running = pool.submit(analyse, client)
        assert pause.reached.wait(10)
        sign_in(users[1])
        assert client.delete(ANALYSIS).status_code == 204
        sign_in(users[0])
        assert not any(run.abandoned for run in analyses._runs.values())
        assert client.delete(ANALYSIS).status_code == 204
        assert client.delete(ANALYSIS).status_code == 204
        pause.finish.set()
        response = running.result()
    assert (response.status_code, response.json()["detail"]) == (409, "This analysis was cancelled")
    assert model.calls == ["requirements"] and len(analyses) == 0


def test_an_analysis_cancelled_in_its_last_call_is_not_delivered(client, model):
    model.on_call = lambda name: client.delete(ANALYSIS) if name == "conclusion" else None
    assert analyse(client).status_code == 409 and len(analyses) == 0


def test_a_new_analysis_replaces_the_previous_one(client, model):
    pause = Pause(model)
    with ThreadPoolExecutor(1) as pool:
        first = pool.submit(analyse, client)
        assert pause.reached.wait(10)
        assert analyse(client).status_code == 200
        pause.finish.set()
        assert first.result().status_code == 409
    assert len(analyses) == 0


def test_the_analyses_have_their_own_store():
    assert analyses is not improvements and analyses is not imports
    assert analyses.max_active < improvements.max_active
