from datetime import date, timedelta
from uuid import uuid4

import pytest
from cv_import_samples import (
    ANSWERS,
    CERTIFICATION,
    EDUCATION,
    SOURCE,
    experience,
    extracted,
    import_model,
)
from fake_model import invalid
from langchain_core.tracers.langchain import LangChainTracer
from langsmith.utils import get_env_var, tracing_is_enabled

from aptum_api.ai.generation import InvalidGenerationError
from aptum_api.ai.pending import PendingStore
from aptum_api.ai.providers import ProviderError
from aptum_api.ai.runtime import PausableRun
from aptum_api.core.exceptions import AptumError, ConflictError, NotFoundError
from aptum_api.modules.cv_import.draft import check_selection
from aptum_api.modules.cv_import.graph import ImportContext, import_graph
from aptum_api.modules.cv_import.grounding import SourceText
from aptum_api.modules.cv_import.store import IMPORT_MESSAGES
from aptum_api.modules.cvs.checks import is_empty_cv
from aptum_api.modules.cvs.models import CV, Project

STATE = {
    "source": SOURCE,
    "current_name": {"first_name": "Rosa", "last_name": None},
    "catalogs": {
        "degrees": ["Bachelor's Degree", "Professional Degree"],
        "languages": {"es": "Spanish", "en": "English"},
        "levels": {"B1": "Intermediate", "C1": "Advanced", "Native": "Native"},
    },
}


def start(*results, source=SOURCE):
    model = import_model(*results)
    run = PausableRun(import_graph())
    return run, model, run.start({**STATE, "source": source}, ImportContext(model))


def items(result) -> dict:
    return {entry["item"]["id"]: entry["item"] for entry in result["entries"]}


def questions(result) -> dict:
    return {question["id"]: question for entry in result["entries"] for question in entry["questions"]}


def test_the_draft_has_items_and_questions():
    _, model, result = start()
    assert len(model.prompts) == 1
    assert list(items(result)) == [
        "name", "headline", "contact", "about", "experience-1", "experience-2", "education-1",
        "skills", "language-es", "language-en", "certification-1", "project-1",
    ]  # fmt: skip
    assert items(result)["name"]["title"] == "Rosa Quispe Mamani"
    assert items(result)["name"]["replaces"] == "Rosa"
    asked = questions(result)
    assert set(asked) == set(ANSWERS)
    assert asked["experience-2.start"]["kind"] == "choice"
    assert [option["value"] for option in asked["experience-2.end"]["options"]] == [
        f"2020-{month:02d}" for month in range(1, 13)
    ]
    assert "Bachiller" in asked["education-1.degree"]["reason"]


def test_build_writes_only_the_chosen_items_and_can_run_again():
    run, model, _ = start()
    chosen = ["experience-2", "about", "contact"]
    content = run.resume({"item_ids": chosen, "answers": ANSWERS})["content"]
    assert set(content["fields"]) == {"summary", "phone", "contact_email", "based_in", "links"}
    assert "SQL \\* Python" in content["fields"]["summary"]
    assert content["fields"]["links"][0]["kind"] == "linkedin"
    [job] = content["experiences"]
    assert tuple(job["employer"]) == ("Textiles Misti", None)
    assert (job["start_date"], job["end_date"]) == (date(2018, 2, 1), date(2020, 11, 1))
    assert content["educations"] == content["languages"] == content["projects"] == []
    again = run.resume({"item_ids": ["skills"], "answers": {}})["content"]
    assert again["skills"] == {None: ["SQL", "Python", "Power BI"]} and again["fields"] == {}
    assert len(model.prompts) == 1


WITH_THREE_PROBLEMS = extracted(phone="999111222", headline="Gerente Regional", links=["https://github.com/otra"])


def test_one_dropped_value_does_not_pay_for_another_call():
    _, model, result = start(extracted(phone="999111222"))
    assert len(model.prompts) == 1
    assert any("999111222" in notice for notice in result["notices"])


def test_a_worse_second_answer_does_not_replace_the_first():
    worse = WITH_THREE_PROBLEMS.model_copy(update={"contact_email": "otra@example.com", "first_name": "Zoila"})
    _, model, result = start(WITH_THREE_PROBLEMS, worse)
    assert len(model.prompts) == 2
    assert items(result)["name"]["title"] == "Rosa Quispe Mamani"


def test_levels_written_with_their_name_are_understood():
    languages = [{"language_code": "es", "proficiency": "Native (Native)"}, {"language_code": "en", "proficiency": "C1 (Advanced)"}]
    _, _, result = start(extracted(languages=languages))
    assert [items(result)[key]["detail"] for key in ("language-es", "language-en")] == ["Native", "C1"]
    assert not [key for key in questions(result) if key.startswith("language")]


def test_the_field_of_study_is_not_shown_twice():
    row = {**EDUCATION, "degree_as_written": "Bachiller en Ingeniería de Sistemas"}
    source = SOURCE + "Bachiller en Ingeniería de Sistemas"
    _, _, result = start(extracted(educations=[row]), source=source)
    assert items(result)["education-1"]["detail"].count("Ingeniería de Sistemas") == 1


def test_invented_content_is_left_out():
    invented = extracted(
        summary="Gestioné US$ 90 millones en retail.",
        experiences=[experience(functions=["Automaticé 12 reportes de ventas.", "Dirigí 45 personas en Francia."])],
        certifications=[{**CERTIFICATION, "name": "PMP"}],
        projects=[{"name": "Cohete Lunar", "description": None, "url": None}],
    )
    _, _, result = start(invented, invented)
    shown = str(items(result))
    assert "Automaticé 12 reportes" in shown
    for value in ("90 millones", "45 personas", "PMP", "Cohete"):
        assert value not in shown
        assert any(value in notice for notice in result["notices"])


@pytest.mark.parametrize(
    ("text", "names"),
    [
        ("Universidad Nacional de Ingenier´ıa", ["Universidad Nacional de Ingeniería"]),
        ("R´ımac Seguros y Per´u SA", ["Rímac Seguros", "Perú SA"]),
        ("Pyt-\nhon, B C P, Node.js", ["Python", "BCP", "NodeJS"]),
        ("Coca-\nCola Servicios", ["Coca-Cola Servicios"]),
        ("Microsoft Office (Word, Excel)", ["Microsoft Excel"]),
    ],
)
def test_grounding_accepts_names_that_pdf_files_break(text, names):
    source = SourceText(text)
    assert all(source.has_words(name) for name in names)
    assert not source.has_words("Red Inventada")


@pytest.mark.parametrize(
    "text", ["987\u2011654\u2011321", "987·654·321", "Cel. 987 654 321 | 912 345 678", "987654321 anexo 12"]
)
def test_grounding_accepts_common_phone_formats(text):
    assert SourceText(text).has_phone("987654321")


@pytest.mark.parametrize(
    "text", ["Mar. 2019 – Set. 2021", "2019-2021", "19 – 21", "marzo de 19 a set. del 21", "mar-19 a set-21"]
)
def test_grounding_accepts_common_date_formats(text):
    source = SourceText(text)
    assert source.has_year(2019) and source.has_year(2021) and not source.has_year(2020)


def test_ungrounded_data_is_retried_with_the_list_of_problems():
    _, model, result = start(WITH_THREE_PROBLEMS, extracted())
    assert len(model.prompts) == 2
    assert "999111222" in model.prompts[1] and "999111222" not in model.prompts[0]
    assert result["notices"] == ["Fundamentos de Datos: the link was left out because it is not a valid web address"]


def test_ungrounded_data_is_dropped_after_the_last_attempt():
    invented = extracted(
        contact_email="otra@example.com",
        phone="999111222",
        experiences=[experience(company="Minera Inventada", start_year=1999)],
        educations=[{**EDUCATION, "institution": "Universidad Inventada", "end_year": 2030}],
        certifications=[{**CERTIFICATION, "issuing_organization": "Emisor Inventado"}],
    )
    _, model, result = start(invented, invented)
    assert len(model.prompts) == 2
    asked = questions(result)
    assert {"experience-1.company", "education-1.institution", "certification-1.issuer"} <= set(asked)
    assert asked["experience-1.start"]["kind"] == "month"
    shown = " ".join(f"{item['title']} {item['detail']}" for item in items(result).values())
    for value in ("otra@example.com", "999111222", "Minera", "1999", "2030", "Inventad"):
        assert value not in shown
        assert any(value in notice for notice in result["notices"])


def test_an_invalid_answer_is_retried_once_and_then_reaches_the_user():
    _, model, result = start(invalid(), extracted())
    assert len(model.prompts) == 2 and result["entries"]
    with pytest.raises(InvalidGenerationError):
        start(invalid(), invalid())


@pytest.mark.parametrize("failure", [invalid(), ProviderError("The provider is limiting this key")])
def test_the_first_answer_is_used_when_the_second_attempt_fails(failure):
    _, model, result = start(WITH_THREE_PROBLEMS, failure)
    assert len(model.prompts) == 2
    assert "experience-1" in items(result)
    assert any("999111222" in notice for notice in result["notices"])


def test_a_provider_failure_is_not_retried():
    model = import_model(ProviderError("No credit left"), extracted())
    with pytest.raises(ProviderError):
        PausableRun(import_graph()).start({**STATE, "source": SOURCE}, ImportContext(model))
    assert len(model.prompts) == 1


def test_skills_and_links_must_be_in_the_file():
    invented = extracted(
        links=["https://www.linkedin.com/in/rosa-quispe-demo/", "https://github.com/otra"],
        skill_groups=[{"name": None, "skills": ["SQL", "Kubernetes"]}],
    )
    _, _, result = start(invented, invented)
    entries = {entry["item"]["id"]: entry["data"] for entry in result["entries"]}
    assert [link["kind"] for link in entries["contact"]["fields"]["links"]] == ["linkedin"]
    assert entries["skills"]["groups"] == [[None, ["SQL"]]]
    assert any("Kubernetes" in notice for notice in result["notices"])


def test_a_job_without_an_end_can_be_the_current_one():
    run, _, result = start(extracted(experiences=[experience(is_current=False)]))
    question = questions(result)["experience-1.end"]
    assert question["kind"] == "month"
    assert [option["value"] for option in question["options"]] == ["current"]
    chosen = {"item_ids": ["experience-1"], "answers": {"experience-1.end": "current"}}
    check_selection(result["entries"], **chosen)
    assert run.resume(chosen)["content"]["experiences"][0]["end_date"] is None


def test_unknown_values_never_fail():
    odd = extracted(
        country_code="ZZ",
        contact_email="",
        links=["javascript:alert(1)", "https://user@evil.example.com", "", "github.com/rosa", "https://github.com/rosa2"],
        languages=[{"language_code": "xx", "proficiency": "C1"}, {"language_code": "", "proficiency": ""}],
        experiences=[experience(start_month=13, end_year=2020, end_month=1)],
        skill_groups=[{"name": "Other", "skills": ["C", "C++", "SQL\x00", "", "x" * 200]}],
        projects=[{"name": "", "description": "", "url": ""}],
    )
    _, model, result = start(odd, source=f"{SOURCE}\nC, C++, {'x' * 200}\ngithub.com/rosa github.com/rosa2")
    assert len(model.prompts) == 1
    contact = next(entry for entry in result["entries"] if entry["item"]["id"] == "contact")
    assert [link["kind"] for link in contact["data"]["fields"]["links"]] == ["github", "other"]
    assert "based_in" not in contact["data"]["fields"]
    skills = next(entry for entry in result["entries"] if entry["item"]["id"] == "skills")
    assert skills["data"]["groups"] == [[None, ["C", "SQL"]]]
    assert not [key for key in items(result) if key.startswith(("language", "project"))]
    assert {"experience-1.start", "experience-1.end"} <= set(questions(result))


@pytest.mark.parametrize(
    ("item_ids", "answers"),
    [
        (["experience-9"], {}),
        (["skills"], {"skills.other": "x"}),
        (["experience-2"], {}),
        (["experience-2"], {**ANSWERS, "experience-2.start": "2019-01"}),
        (["education-1"], {"education-1.degree": "Inventado"}),
        (["certification-1"], {"certification-1.issuer": " \x00 "}),
    ],
)
def test_wrong_selections_are_rejected(item_ids, answers):
    _, _, result = start()
    with pytest.raises(AptumError):
        check_selection(result["entries"], item_ids, answers)


@pytest.mark.parametrize("answer", ["2020", "2020-13", "1800-01", "2020-1", "٢٠٢٠-01"])
def test_months_must_be_valid_and_in_order(answer):
    _, _, result = start(extracted(experiences=[experience(start_year=None)]))
    with pytest.raises(AptumError):
        check_selection(result["entries"], ["experience-1"], {"experience-1.start": answer})
    _, _, result = start(extracted(experiences=[experience(is_current=False)]))
    with pytest.raises(AptumError, match="before the start"):
        check_selection(result["entries"], ["experience-1"], {"experience-1.end": "2021-01"})


def test_grounding_ignores_case_accents_spaces_and_separators():
    text = SourceText("BANCO  DE CRÉDITO (Perú)\nana.perez @example.com Tel: (01) 444-5566\nMar 19 - 2020-21 05/2017")
    assert text.has_name("Banco de Credito - Peru") and text.has_name("BancodeCrédito")
    assert not text.has_name("Red") and not text.has_name("---")
    assert text.has_email("ANA.perez@example.com") and not text.has_email("perez@example.com")
    assert text.has_phone("014445566") and not text.has_phone("01444556") and not text.has_phone("+51014445566")
    assert all(text.has_year(year) for year in (2017, 2019, 2020, 2021)) and not text.has_year(2018)


def test_the_key_and_the_model_are_never_in_the_state():
    model = import_model()
    model.api_key = "sk-synthetic-secret"
    run = PausableRun(import_graph())
    run.start(STATE, ImportContext(model))
    saver = run._saver
    stored = repr((dict(saver.storage), dict(saver.writes), dict(saver.blobs)))
    assert "Textiles Misti" in stored
    assert "sk-synthetic-secret" not in stored and "FakeModel" not in stored
    run.erase()
    assert not (saver.storage or saver.writes or saver.blobs)


@pytest.mark.parametrize("name", ["LANGSMITH_TRACING", "LANGCHAIN_TRACING_V2", "LANGCHAIN_TRACING"])
def test_tracing_is_off_even_with_its_variables(monkeypatch, name):
    created = []
    monkeypatch.setattr(LangChainTracer, "__init__", lambda self, *args, **kwargs: created.append(self))
    monkeypatch.setenv(name, "true")
    monkeypatch.setenv("LANGSMITH_API_KEY", "synthetic")
    get_env_var.cache_clear()
    assert tracing_is_enabled()
    enabled = []
    model = import_model()
    model.on_call = lambda: enabled.append(tracing_is_enabled())
    run = PausableRun(import_graph())
    run.start(STATE, ImportContext(model))
    run.resume({"item_ids": ["skills"], "answers": {}})
    assert enabled == [False] and created == []
    get_env_var.cache_clear()


class Clock:
    now = 0.0

    def __call__(self) -> float:
        return self.now


@pytest.fixture
def store():
    clock = Clock()
    store = PendingStore(IMPORT_MESSAGES, max_runs=2, clock=clock)
    store.advance = lambda seconds: setattr(clock, "now", clock.now + seconds)
    yield store
    store.clear()


def add(store, user_id):
    pending = store.open(user_id, uuid4(), PausableRun(import_graph()))
    store.wait_for_user(pending, [])
    return pending


def test_one_import_per_user_and_a_maximum(store):
    first = add(store, 1)
    second = add(store, 1)
    assert len(store) == 1
    with pytest.raises(NotFoundError):
        store.claim(first.id, 1)
    store.claim(second.id, 1)
    with pytest.raises(ConflictError, match="still being read"):
        add(store, 1)
    add(store, 2)
    with pytest.raises(ConflictError, match="Too many"):
        add(store, 3)


def test_imports_expire_but_not_while_they_are_saved(store):
    waiting, saving = add(store, 1), add(store, 2)
    store.claim(saving.id, 2)
    store.advance(30 * 60)
    with pytest.raises(NotFoundError):
        store.claim(waiting.id, 1)
    assert len(store) == 1
    store.release(saving)
    assert len(store) == 0 and not saving.run._saver.storage


def test_a_timer_erases_expired_imports_without_requests():
    store = PendingStore(IMPORT_MESSAGES, lifetime=timedelta(milliseconds=20))
    pending = add(store, 1)
    pending.timer.join(2)
    assert len(store) == 0


def test_only_the_owner_reaches_an_import(store):
    pending = add(store, 1)
    for user_id, cv_id in ((2, pending.subject_id), (1, uuid4())):
        with pytest.raises(NotFoundError):
            store.claim(pending.id, user_id, cv_id)
    assert store.claim(pending.id, 1, pending.subject_id) is pending


def test_an_empty_cv_may_have_a_name_and_a_target_role():
    assert is_empty_cv(CV(first_name="Rosa", target_role="Data analyst", headline="  ", links=[]))
    assert not is_empty_cv(CV(based_in="PE"))
    assert not is_empty_cv(CV(projects=[Project(name="Tablero")]))
