import logging
from concurrent.futures import ThreadPoolExecutor
from threading import Event

import pytest
import sqlalchemy as sa
from cv_import_samples import SOURCE, extracted
from factories import actor
from fake_model import FakeModel
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session
from test_migrations import URL, alembic, roles_sync, wipe

from aptum_api.ai.providers import ProviderError
from aptum_api.common.enums import AiProvider
from aptum_api.core.dependencies import get_current_user, get_db
from aptum_api.main import app
from aptum_api.modules.ai_settings.schemas import AiCredentials
from aptum_api.modules.ai_settings.service import AiSettingsService
from aptum_api.modules.cv_import import service as import_service
from aptum_api.modules.cv_import.store import imports
from aptum_api.modules.cvs.models import CV
from aptum_api.modules.roles.repository import RoleRepository
from aptum_api.modules.text_improvement import service
from aptum_api.modules.text_improvement.generation import (
    Analysis,
    Evaluation,
    WrittenItems,
    WrittenText,
)
from aptum_api.modules.text_improvement.store import improvements
from aptum_api.modules.users.service import UserService

pytestmark = pytest.mark.skipif(not URL, reason="MIGRATION_TEST_DATABASE_URL not set")
IMPROVEMENTS = "/cvs/current/text-improvements"
KEY = "sk-synthetic-secret"
BODY = {
    "kind": "summary",
    "language": "es",
    "description": "Atendía a 40 clientes al día.",
    "current_text": None,
    "current_items": [],
    "role": None,
    "organization": None,
}
GOOD = WrittenText(text="Atendí a 40 clientes al día.")
INVENTED = WrittenText(text="Atendí a 90 clientes al día.")
FINE = Evaluation(unsupported_claims=[], clarity_problems=[])
COMPLETE = Analysis(missing_details=[])
ASKS = Analysis(missing_details=[{"question": "¿Cuánto vendías?", "reason": "Muestra tu resultado."}])
ANSWERS = [{"question_id": "question-1", "answer": None}]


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
        session.query(CV).filter(CV.user_id == ids[0]).update({CV.target_role: "Supervisora"})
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
    improvements.clear()
    imports.clear()


@pytest.fixture
def model(monkeypatch):
    fake = FakeModel()

    def build(provider, model, api_key):
        assert (provider, model, api_key) == (AiProvider.openai, "synthetic", KEY)
        return fake

    monkeypatch.setattr(service, "ProviderModel", build)
    return fake


def sign_in(user_id):
    app.dependency_overrides[get_current_user] = lambda: actor("user", user_id)


def start(client, **changes):
    return client.post(IMPROVEMENTS, json={**BODY, **changes})


def answer(client, draft, answers=ANSWERS, **options):
    return client.post(f"{IMPROVEMENTS}/{draft['id']}/answers", json={"answers": answers}, **options)


def test_a_proposal_is_not_saved_and_leaves_nothing_in_memory(client, model, engine, caplog):
    caplog.set_level(logging.DEBUG)
    before = client.get("/cvs/current").json()
    in_use = []
    model.on_call = lambda: in_use.append(engine.pool.checkedout())
    model.results = [COMPLETE, GOOD, FINE]
    response = start(client)
    assert response.status_code == 200, response.text
    assert response.json() == {
        "id": None, "status": "proposal", "questions": [], "text": GOOD.text, "items": None, "notices": [],
    }  # fmt: skip
    assert in_use == [0, 0, 0] and len(improvements) == 0
    assert "Supervisora" in model.prompts[0]
    assert client.get("/cvs/current").json() == before
    for secret in (KEY, "clientes", "Supervisora"):
        assert secret not in caplog.text


def test_questions_and_answers(client, model, engine):
    before = client.get("/cvs/current").json()
    model.results = [ASKS]
    draft = start(client, kind="responsibilities", current_items=["Vendía ropa"]).json()
    assert draft["status"] == "questions" and draft["id"]
    assert draft["questions"] == [
        {"id": "question-1", "text": "¿Cuánto vendías?", "reason": "Muestra tu resultado."}
    ]
    assert (draft["text"], draft["items"], draft["notices"]) == (None, None, [])
    in_use = []
    model.on_call = lambda: in_use.append(engine.pool.checkedout())
    model.results = [WrittenItems(items=["Vendí ropa"]), FINE]
    done = answer(client, draft, [])
    assert done.status_code == 200, done.text
    assert done.json() == {
        "id": None, "status": "proposal", "questions": [], "text": None, "items": ["Vendí ropa"], "notices": [],
    }  # fmt: skip
    assert in_use == [0, 0] and len(improvements) == 0
    assert answer(client, draft).status_code == 404
    assert client.get("/cvs/current").json() == before


def test_wrong_answers_keep_the_draft(client, model):
    model.results = [ASKS, GOOD, FINE]
    draft = start(client).json()
    unknown = [{"question_id": "question-9", "answer": "1"}]
    assert answer(client, draft, unknown).status_code == 400
    assert answer(client, draft, ANSWERS * 2).status_code == 400
    assert answer(client, draft, [{"question_id": "question-1", "answer": "x" * 301}]).status_code == 422
    assert len(model.prompts) == 1
    assert answer(client, draft).status_code == 200


def test_a_provider_failure_after_the_answers_can_be_retried(client, model, monkeypatch):
    model.results = [ASKS]
    draft = start(client).json()
    model.results = [ProviderError("No credit left")]
    failed = answer(client, draft, [{"question_id": "question-1", "answer": "10"}])
    assert (failed.status_code, failed.json()["detail"]) == (400, "No credit left")
    keys = []
    changed = AiCredentials(provider=AiProvider.google, model="another", api_key="sk-another")
    monkeypatch.setattr(AiSettingsService, "credentials", lambda self, user_id: changed)
    monkeypatch.setattr(service, "ProviderModel", lambda *values: keys.append(values) or model)
    model.results = [WrittenText(text="Vendí 20 prendas."), FINE]
    done = answer(client, draft, [{"question_id": "question-1", "answer": "20"}])
    assert done.json()["text"] == "Vendí 20 prendas."
    assert keys == [(AiProvider.google, "another", "sk-another")]
    assert len(improvements) == 0


def test_invented_figures_are_a_clear_error(client, model):
    model.results = [COMPLETE, INVENTED, INVENTED]
    response = start(client)
    assert response.status_code == 400 and "figures that you did not give" in response.json()["detail"]
    assert "90" not in response.text and len(improvements) == 0


def test_a_failed_start_leaves_nothing(client, model, monkeypatch):
    model.results = [ProviderError("No credit left")]
    assert start(client).status_code == 400
    model.results = [RuntimeError("unexpected")]
    assert start(client).status_code == 500
    monkeypatch.setattr(AiSettingsService, "credentials", lambda self, user_id: None)
    response = start(client)
    assert response.status_code == 400 and "Settings" in response.json()["detail"]
    assert len(improvements) == 0


def test_only_the_owner_and_its_cv_reach_a_draft(client, model, users, engine):
    model.results = [ASKS, GOOD, FINE]
    draft = start(client).json()
    with Session(engine) as session:
        other = CV(user_id=users[0], name="Other", is_default=False)
        session.add(other)
        session.commit()
        other_id = str(other.id)
        theirs = str(session.scalar(sa.select(CV.id).where(CV.user_id == users[1])))
    assert answer(client, draft, headers={"X-Aptum-CV": other_id}).status_code == 404
    assert client.post(IMPROVEMENTS, json=BODY, headers={"X-Aptum-CV": theirs}).status_code == 404
    sign_in(users[1])
    assert answer(client, draft).status_code == 404
    assert client.delete(f"{IMPROVEMENTS}/{draft['id']}").status_code == 404
    sign_in(users[0])
    assert answer(client, draft).status_code == 200


def test_a_draft_can_be_discarded(client, model):
    model.results = [ASKS]
    draft = start(client).json()
    assert client.delete(f"{IMPROVEMENTS}/{draft['id']}").status_code == 204
    assert len(improvements) == 0
    assert answer(client, draft).status_code == 404


def test_two_answers_at_the_same_time_write_once(client, model):
    model.results = [ASKS, GOOD, FINE]
    draft = start(client).json()
    writing, finish = Event(), Event()

    def wait():
        writing.set()
        assert finish.wait(10)

    model.on_call = wait
    with ThreadPoolExecutor(1) as pool:
        first = pool.submit(answer, client, draft)
        assert writing.wait(10)
        assert answer(client, draft).status_code == 409
        finish.set()
        assert first.result().status_code == 200
    assert len(model.prompts) == 3


class Pause:
    def __init__(self, model):
        self.reached, self.finish = Event(), Event()
        model.on_call = self

    def __call__(self):
        if not self.reached.is_set():
            self.reached.set()
            assert self.finish.wait(10)


def test_a_new_start_replaces_the_text_that_is_being_written(client, model):
    model.results = [COMPLETE]
    pause = Pause(model)
    with ThreadPoolExecutor(1) as pool:
        first = pool.submit(start, client)
        assert pause.reached.wait(10)
        waiting = model.results.pop(0)
        model.results = [ASKS]
        draft = start(client)
        assert draft.status_code == 200 and draft.json()["status"] == "questions"
        assert len(improvements) == 2
        model.results = [waiting]
        pause.finish.set()
        cancelled = first.result()
    assert (cancelled.status_code, cancelled.json()["detail"]) == (409, "This text was cancelled")
    assert model.schemas == [Analysis, Analysis] and len(improvements) == 1
    model.results = [GOOD, FINE]
    assert answer(client, draft.json()).status_code == 200


@pytest.mark.parametrize("result", [GOOD, ProviderError("No credit left"), RuntimeError("unexpected")])
def test_a_draft_discarded_while_it_is_written_does_not_come_back(client, model, result):
    model.results = [ASKS]
    draft = start(client).json()
    model.results = [result, FINE]
    pause = Pause(model)
    with ThreadPoolExecutor(1) as pool:
        first = pool.submit(answer, client, draft)
        assert pause.reached.wait(10)
        assert client.delete(f"{IMPROVEMENTS}/{draft['id']}").status_code == 204
        assert answer(client, draft).status_code == 404
        assert client.delete(f"{IMPROVEMENTS}/{draft['id']}").status_code == 404
        pause.finish.set()
        status = first.result().status_code
    assert status == (500 if isinstance(result, RuntimeError) else 409)
    assert model.schemas == [Analysis, WrittenText]
    assert len(improvements) == 0 and answer(client, draft).status_code == 404


def test_the_last_call_of_a_discarded_draft_does_not_deliver_it(client, model):
    model.results = [ASKS]
    draft = start(client).json()
    model.results = [GOOD, FINE]
    model.on_call = lambda: (
        client.delete(f"{IMPROVEMENTS}/{draft['id']}") if model.schemas[-1] is Evaluation else None
    )
    assert answer(client, draft).status_code == 409
    assert len(improvements) == 0


def test_a_pending_import_is_kept(client, model, monkeypatch):
    monkeypatch.setattr(import_service, "read_cv_file", lambda filename, content: SOURCE)
    monkeypatch.setattr(import_service, "ProviderModel", lambda *values: FakeModel(extracted()))
    imported = client.post("/cvs/current/imports", files={"file": ("cv.pdf", b"synthetic")}).json()
    model.results = [ASKS]
    draft = start(client).json()
    assert (len(imports), len(improvements)) == (1, 1)
    chosen = {"item_ids": ["headline"], "answers": {}}
    saved = client.post(f"/cvs/current/imports/{imported['id']}/confirm", json=chosen)
    assert saved.status_code == 200 and saved.json()["target_role"] == "Supervisora"
    model.results = [GOOD, FINE]
    assert answer(client, draft).status_code == 200


def test_the_target_role_is_saved_copied_and_never_exported(client, users):
    long = client.patch("/cvs/current", json={"target_role": "x" * 256})
    assert long.status_code == 422
    saved = client.patch("/cvs/current", json={"first_name": "Rosa", "target_role": " Jefa de tienda "})
    assert saved.json()["target_role"] == "Jefa de tienda"
    markdown = client.get("/cvs/current/export/markdown")
    assert markdown.status_code == 200 and "Jefa de tienda" not in markdown.text
    app.dependency_overrides[get_current_user] = lambda: actor("user", users[0], permissions={"cv:manage_multiple"})
    copy = client.post("/cvs", json={"name": "Copy", "source_cv_id": saved.json()["id"]}).json()
    copied = client.get("/cvs/current", headers={"X-Aptum-CV": copy["id"]}).json()
    assert copied["target_role"] == "Jefa de tienda"
    assert client.patch("/cvs/current", json={"target_role": " "}).json()["target_role"] is None
