import logging
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

import pytest
import sqlalchemy as sa
from cv_import_samples import ANSWERS, SOURCE, extracted
from factories import actor
from fake_model import FakeModel, invalid
from fastapi.testclient import TestClient
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from test_migrations import URL, alembic, roles_sync, wipe

from aptum_api.common.enums import AiProvider
from aptum_api.core.dependencies import get_current_user, get_db
from aptum_api.main import app
from aptum_api.modules.ai_settings.schemas import AiCredentials
from aptum_api.modules.ai_settings.service import AiSettingsService
from aptum_api.modules.cv_import import service
from aptum_api.modules.cv_import.store import imports
from aptum_api.modules.cvs.models import CV
from aptum_api.modules.roles.repository import RoleRepository
from aptum_api.modules.users.service import UserService

pytestmark = pytest.mark.skipif(not URL, reason="MIGRATION_TEST_DATABASE_URL not set")
IMPORTS = "/cvs/current/imports"
KEY = "sk-synthetic-secret"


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
        session.query(CV).filter(CV.user_id == ids[0]).update({CV.first_name: "Rosita", CV.timezone_label: "PET"})
        session.commit()
        return ids


@pytest.fixture
def client(engine, users, monkeypatch):
    def db():
        with Session(engine, autoflush=False) as session:
            yield session

    credentials = AiCredentials(provider=AiProvider.openai, model="synthetic", api_key=KEY)
    monkeypatch.setattr(AiSettingsService, "credentials", lambda self, user_id: credentials)
    monkeypatch.setattr(service, "read_cv_file", lambda filename, content: SOURCE)
    app.dependency_overrides[get_db] = db
    sign_in(users[0])
    yield TestClient(app, raise_server_exceptions=False)
    app.dependency_overrides.clear()
    imports.clear()


def sign_in(user_id: int) -> None:
    app.dependency_overrides[get_current_user] = lambda: actor("user", user_id)


@pytest.fixture
def model(monkeypatch):
    fake = FakeModel(extracted(), extracted())

    def build(provider, model, api_key):
        assert (provider, model, api_key) == (AiProvider.openai, "synthetic", KEY)
        return fake

    monkeypatch.setattr(service, "ProviderModel", build)
    return fake


def upload(client):
    return client.post(IMPORTS, files={"file": ("cv.pdf", b"synthetic")})


def confirm(client, draft, item_ids=None, answers=ANSWERS):
    chosen = item_ids or [item["id"] for item in draft["items"]]
    return client.post(f"{IMPORTS}/{draft['id']}/confirm", json={"item_ids": chosen, "answers": answers})


def test_the_whole_cv_is_saved(client, model, engine, caplog):
    caplog.set_level(logging.DEBUG)
    in_use = []
    model.on_call = lambda: in_use.append(engine.pool.checkedout())
    started = upload(client)
    assert started.status_code == 201, started.text
    draft = started.json()
    assert in_use == [0]
    assert draft["items"][0]["replaces"] == "Rosita"
    saved = confirm(client, draft)
    assert saved.status_code == 200, saved.text
    cv = saved.json()
    assert (cv["first_name"], cv["headline"], cv["timezone_label"]) == ("Rosa", "Analista de Datos", "PET")
    assert [job["start_date"] for job in cv["experiences"]] == ["2021-03", "2018-02"]
    assert cv["experiences"][0]["functions"][0]["description"] == "Automaticé 12 reportes de ventas."
    assert cv["educations"][0]["degree"]["name"] == "Bachelor's Degree"
    assert len(cv["skills"]) == 3 and len(cv["languages"]) == 2
    assert cv["certifications"][0]["issuing_organization"] == "Instituto Misti"
    assert len(imports) == 0 and confirm(client, draft).status_code == 404
    for secret in (KEY, "Quispe", "Misti", "999"):
        assert secret not in caplog.text
    assert upload(client).status_code == 409


def test_only_the_chosen_items_are_saved(client, model):
    cv = confirm(client, upload(client).json(), ["headline", "skills"], {}).json()
    assert cv["headline"] and cv["skills"]
    assert (cv["first_name"], cv["contact_email"], cv["summary"]) == ("Rosita", None, None)
    assert cv["experiences"] == cv["languages"] == cv["projects"] == []


def test_wrong_answers_keep_the_import(client, model):
    draft = upload(client).json()
    assert confirm(client, draft, answers={}).status_code == 400
    assert confirm(client, draft, ["nothing"]).status_code == 400
    assert confirm(client, draft).status_code == 200
    assert len(model.prompts) == 1


def test_a_failed_save_can_be_confirmed_again(client, model, monkeypatch, caplog):
    draft = upload(client).json()

    def fail(db, cv, content, **options):
        write(db, cv, content, **options)
        db.flush()
        raise IntegrityError("INSERT", {}, Exception("Key (name)=(Textiles Misti)"))

    write = service.write_cv
    monkeypatch.setattr(service, "write_cv", fail)
    assert confirm(client, draft).status_code == 409
    assert "Misti" not in caplog.text
    assert client.get("/cvs/current").json()["experiences"] == []
    monkeypatch.setattr(service, "write_cv", write)
    assert confirm(client, draft, ["headline", "experience-1"]).status_code == 200
    assert len(client.get("/cvs/current").json()["experiences"]) == 1
    assert len(model.prompts) == 1


def test_two_confirms_save_once(client, model):
    draft = upload(client).json()
    barrier = Barrier(2)

    def send(_):
        barrier.wait()
        return confirm(client, draft).status_code

    with ThreadPoolExecutor(2) as pool:
        codes = sorted(pool.map(send, range(2)))
    assert codes[0] == 200 and codes[1] in (404, 409)
    assert len(client.get("/cvs/current").json()["experiences"]) == 2


def test_a_cv_filled_meanwhile_is_not_overwritten(client, model):
    draft = upload(client).json()
    assert client.patch("/cvs/current", json={"headline": "Mine"}).status_code == 200
    assert confirm(client, draft).status_code == 409
    assert client.get("/cvs/current").json()["headline"] == "Mine"


def test_other_users_and_cancel(client, model, users):
    draft = upload(client).json()
    sign_in(users[1])
    assert confirm(client, draft).status_code == 404
    assert client.delete(f"{IMPORTS}/{draft['id']}").status_code == 404
    sign_in(users[0])
    assert client.delete(f"{IMPORTS}/{draft['id']}").status_code == 204
    assert len(imports) == 0
    assert confirm(client, draft).status_code == 404


def test_failures_erase_the_import(client, model, monkeypatch):
    model.results = [invalid(), invalid()]
    assert upload(client).status_code == 400
    empty = {name: [] for name in ("links", "experiences", "educations", "skill_groups", "languages", "projects")}
    texts = dict.fromkeys(("first_name", "last_name", "headline", "summary", "phone", "contact_email", "country_code"))
    model.results = [extracted(**empty, **texts, certifications=[])]
    assert "No CV data" in upload(client).json()["detail"]
    assert len(imports) == 0
    monkeypatch.setattr(AiSettingsService, "credentials", lambda self, user_id: None)
    response = upload(client)
    assert response.status_code == 400 and "Settings" in response.json()["detail"]


def test_a_second_file_waits_for_the_first(client, model):
    second = []
    model.on_call = lambda: second or second.append(upload(client))
    assert upload(client).status_code == 201
    assert second[0].status_code == 409 and "still being read" in second[0].json()["detail"]


def test_reading_a_file_counts_as_an_import_and_frees_the_database(client, model, engine, monkeypatch):
    seen = []

    def read(filename, content):
        if not seen:
            seen.append(engine.pool.checkedout())
            seen.append(upload(client).status_code)
        return SOURCE

    monkeypatch.setattr(service, "read_cv_file", read)
    assert upload(client).status_code == 201
    assert seen == [0, 409]
