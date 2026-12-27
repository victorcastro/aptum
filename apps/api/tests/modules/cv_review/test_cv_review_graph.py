import json
import re
from dataclasses import replace

import pytest
from support.clock import Clock
from support.cv_review_model import ReviewModel
from support.cv_review_samples import TODAY, content
from support.fake_model import invalid

from aptum_api.ai.json_schema import portable_schema
from aptum_api.ai.pending import RunAbandonedError
from aptum_api.ai.prompting import DATA_RULE
from aptum_api.ai.providers import ProviderError
from aptum_api.ai.runtime import PausableRun
from aptum_api.common.enums import TextLanguage
from aptum_api.core.exceptions import AptumError
from aptum_api.modules.cv_review.checks import (
    MAX_COMPACT_PASSAGE,
    CVEvidence,
    cleaned_requirements,
    final_priorities,
    fit_from_requirements,
)
from aptum_api.modules.cv_review.generation import (
    Conclusion,
    RoleRequirements,
    SectionAnalysis,
)
from aptum_api.modules.cv_review.graph import (
    FAILED_SECTIONS_NOTICE,
    LONG_CV_NOTICE,
    NO_CONCLUSION_NOTICE,
    NO_FIT_NOTICE,
    NO_TIME,
    UNKNOWN_ROLE,
    AnalysisContext,
    analysis_graph,
    initial_state,
)
from aptum_api.modules.cv_review.privacy import PersonalData
from aptum_api.modules.cv_review.prompts import section_prompts
from aptum_api.modules.cv_review.review import review_content
from aptum_api.modules.cv_review.schemas import (
    AnalysisSection,
    FindingSeverity,
    FindingSource,
)
from aptum_api.modules.cv_review.store import RequirementsMemory

KEY = "sk-synthetic-secret"
SECTIONS = ["presentation", "experience", "projects", "background"]
ES, EN = TextLanguage.es, TextLanguage.en
QUOTE = "Cuadro la caja al cierre del turno."


def problem(quote=QUOTE, **changes):
    return {
        "kind": "vague", "severity": "suggestion", "entry": "job-1", "field": None, "quote": quote, "title": "Falta contexto",
        "detail": "Di con qué herramienta lo haces, si usas alguna.", **changes,
    }  # fmt: skip


def analysis(matches=(), strengths=(), problems=(), misspellings=()):
    return SectionAnalysis(
        matches=[{"requirement": requirement, "status": status, "quote": quote} for requirement, status, quote in matches],
        strengths=[{"text": text, "quote": quote} for text, quote in strengths],
        problems=list(problems),
        misspellings=[{"entry": None, "written": written, "correct": correct} for written, correct in misspellings],
    )


def run(model, source="saleswoman", language=ES, clock=None, check_active=lambda: None):
    source = content(source) if isinstance(source, str) else source
    pausable = PausableRun(analysis_graph(), max_concurrency=2)
    context = AnalysisContext(model, source, language, TODAY, check_active, clock=clock or Clock())
    return pausable, pausable.start(initial_state(), context)


def result_of(model, *args, **options):
    result = run(model, *args, **options)[1]
    return {**result["checked"], **result["conclusion"], "review": result["review"]}


def test_a_full_analysis():
    model = ReviewModel(
        experience=analysis(
            matches=[("r1", "shown", "Atiendo a 40 clientes al día"), ("r2", "shown", QUOTE)],
            strengths=[("Ya tratas con clientes todos los días.", "atiendo a **40** clientes  al día")],
            problems=[problem()],
        ),
        conclusion=Conclusion(found=[], summary="Muestras trato con clientes.", priorities=["f7", "f1", "f7", "f99"]),
    )
    result = result_of(model)
    assert model.calls[0] == "requirements" and model.calls[-1] == "conclusion"
    assert sorted(model.calls[1:-1]) == ["background", "experience", "presentation"]
    assert result["strengths"] == [
        {"text": "Ya tratas con clientes todos los días.", "quote": "Atiendo a 40 clientes al día"}
    ]
    assert [item["status"] for item in result["requirements"]] == ["shown", "shown", "missing", "missing"]
    assert (result["fit"], result["summary"], result["notices"]) == ("medium", "Muestras trato con clientes.", [])
    assert [item["code"] for item in result["findings"]] == ["vague_text", "requirement_not_shown", "requirement_not_shown"]
    ids = {item["id"] for item in [*result["findings"], *result["review"]["findings"]]}
    assert len(result["priorities"]) == 2 and set(result["priorities"]) <= ids


def test_the_review_is_the_same_as_the_one_of_the_rules_and_ai_never_changes_it():
    expected = review_content(content("saleswoman"), TODAY).model_dump(mode="json")
    model = ReviewModel(
        experience=analysis(problems=[problem(entry=None, quote="Vendedora")]),
        conclusion=Conclusion(found=[], summary="Todo está muy bien.", priorities=[]),
    )
    result = result_of(model)
    assert result["review"] == expected
    assert all(item["affects_score"] is False and item["category"] is None for item in result["findings"])


def test_at_most_six_calls_and_two_at_a_time():
    model = ReviewModel(seconds=0.05)
    result_of(model, "complete")
    assert len(model.calls) == 6 and sorted(model.calls[1:5]) == sorted(SECTIONS)
    assert model.most_running == 2


def test_a_run_without_a_limit_is_as_before():
    model = ReviewModel(seconds=0.05)
    context = AnalysisContext(model, content("complete"), ES, TODAY)
    PausableRun(analysis_graph()).start(initial_state(), context)
    assert model.most_running > 2


def test_one_failed_section_is_a_partial_result():
    model = ReviewModel(background=ProviderError("Busy"), experience=analysis(problems=[problem()]))
    state = run(model)[1]
    assert [item["section"] for item in state["sections"] if item["failure"]] == ["background"]
    result = result_of(model)
    assert result["notices"] == [FAILED_SECTIONS_NOTICE, NO_FIT_NOTICE] and result["fit"] is None
    assert not [item for item in result["findings"] if item["code"] == "requirement_not_shown"]


@pytest.mark.parametrize("failure", [ProviderError("No credit left"), invalid()])
def test_a_failure_of_the_requirements_or_of_every_section_is_an_error(failure):
    model = ReviewModel(requirements=failure)
    with pytest.raises(type(failure), match=re.escape(failure.detail)):
        run(model)
    assert model.calls == ["requirements"]
    model = ReviewModel(default=failure)
    with pytest.raises(AptumError, match=re.escape(failure.detail)):
        run(model)
    assert "conclusion" not in model.calls


@pytest.mark.parametrize("requirements", [[], ["  "], ["Visita https://example.com"], ["Menos de 30 años"]])
def test_a_role_without_valid_requirements_is_an_error(requirements):
    with pytest.raises(AptumError, match=re.escape(UNKNOWN_ROLE)):
        run(ReviewModel(requirements=RoleRequirements(requirements=requirements)))


def test_a_failed_conclusion_does_not_lose_the_analysis():
    shown = [(f"r{number}", "shown", QUOTE) for number in range(1, 5)]
    model = ReviewModel(experience=analysis(matches=shown), conclusion=ProviderError("Busy"))
    result = result_of(model)
    assert result["fit"] == "high" and result["notices"] == [NO_CONCLUSION_NOTICE] and result["summary"]
    findings = [*result["review"]["findings"], *result["findings"]]
    assert result["priorities"] == [item["id"] for item in findings][:5]


def test_a_failed_section_that_cannot_change_the_fit_keeps_it():
    shown = [(f"r{number}", "shown", QUOTE) for number in range(1, 5)]
    result = result_of(ReviewModel(presentation=invalid(), experience=analysis(matches=shown), conclusion=invalid()))
    assert result["fit"] == "high" and result["notices"] == [FAILED_SECTIONS_NOTICE, NO_CONCLUSION_NOTICE]


@pytest.mark.parametrize(
    "changes",
    [
        {"quote": "Dirigí a un equipo de ventas"},
        {"quote": ""},
        {"quote": "a"},
        {"quote": "caj"},
        {"entry": "job-99"},
        {"entry": "project-1"},
        {"entry": "1"},
        {"quote": "Colegio Ejemplo", "entry": None},
        {"title": "Vendiste 300 prendas"},
        {"detail": "Di que atendiste a cincuenta clientes."},
        {"detail": "Agrega tu edad."},
        {"detail": "Pon una foto profesional."},
        {"detail": "Explica el vacío laboral."},
        {"detail": "Mira https://example.com para mejorar."},
        {"title": " "},
    ],
)
def test_a_problem_without_support_is_discarded(changes):
    source = replace(content("complete"), summary=content("saleswoman").summary, jobs=content("saleswoman").jobs)
    source = replace(source, jobs=(replace(source.jobs[0], bullets=(QUOTE, *source.jobs[0].bullets[:1])),))
    valid = result_of(ReviewModel(experience=analysis(problems=[problem()])), source)
    assert valid["findings"][0]["code"] == "vague_text"
    result = result_of(ReviewModel(experience=analysis(problems=[problem(**changes)])), source)
    assert "vague_text" not in [item["code"] for item in result["findings"]]


def test_a_valid_problem_points_to_its_text():
    source = content("complete")
    quote = "**Trained**   four new ASSISTANTS"
    made = problem(quote, entry="job-2", kind="unclear", severity="warning", title="# Say <b>more</b>", detail="- Explain `it`.")
    finding = result_of(ReviewModel(experience=analysis(problems=[made, made])), source, EN)["findings"][0]
    assert finding["id"].startswith("ai-unclear_text-")
    assert (finding["section"], finding["entry_id"], finding["field"]) == ("experience", 2, "functions")
    assert (finding["text_kind"], finding["quote"]) == ("responsibilities", "Trained four new assistants")
    assert (finding["title"], finding["detail"], finding["source"]) == ("Say more", "Explain it.", "ai")


def test_only_a_problem_about_the_text_of_a_rule_is_discarded():
    made = [problem("inventarios del almacén"), problem()]
    result = result_of(ReviewModel(experience=analysis(problems=made)))
    assert [item["quote"] for item in result["review"]["findings"] if item["code"] == "filler_phrase"] == [
        "Responsable de los inventarios del almacén."
    ]
    assert [item["quote"] for item in result["findings"] if item["code"] == "vague_text"] == [QUOTE.rstrip(".")]


def test_what_the_cv_already_says_is_not_missing():
    requirements = RoleRequirements(requirements=["Excel", "Inventarios", "Atención al cliente", "Contabilidad de costos"])
    result = result_of(ReviewModel(requirements=requirements), "saleswoman")
    assert [item["status"] for item in result["requirements"]] == ["missing", "partial", "partial", "missing"]
    not_shown = [item for item in result["findings"] if item["code"] == "requirement_not_shown"]
    assert [item["title"] for item in not_shown] == [
        "No encontramos «Excel» en tu CV", "No encontramos «Contabilidad de costos» en tu CV",
    ]  # fmt: skip
    assert all(item["detail"].startswith("Si tienes experiencia") for item in not_shown)


def one_job(role, *bullets, **changes):
    source = content("saleswoman")
    return replace(source, target_role=role, summary=None, skills=(), jobs=(replace(source.jobs[0], bullets=bullets, skills=()),), **changes)


def statuses(result):
    return [item["status"] for item in result["requirements"]]


def test_a_requirement_needs_all_its_main_words_in_a_text_of_the_cv():
    names = ["Uso de electrodos", "Gestión de inventarios", "Soldadura TIG", "Control de calidad", "Contabilidad general", "Trabajo en equipo"]
    source = one_job("Soldador", "Preparé el electrodo para soldadura.", "Llevé inventarios de piezas de calidad con un equipo.")
    made = analysis(strengths=[("Tienes contabilidad general.", "Llevé inventarios")])
    result = result_of(ReviewModel(requirements=RoleRequirements(requirements=names), experience=made), source)
    assert statuses(result) == ["partial", "partial", "missing", "missing", "missing", "missing"]
    assert len([item for item in result["findings"] if item["code"] == "requirement_not_shown"]) == 4


def test_the_report_has_only_its_language():
    made = analysis(
        strengths=[("Tienes más de un año en ventas.", QUOTE), ("You serve customers.", "Atiendo a 40 clientes")],
        problems=[
            problem(title="Titular no muestra mantenimiento", detail="Say which tool you used."),
            problem("elegir tallas", title="Say how you help", detail="Explain what you do when you say «los ayudo a elegir tallas»."),
        ],
    )
    last = Conclusion(found=[], summary="You know how to serve customers. Tienes más de un año con la caja.", priorities=[])
    model = ReviewModel(experience=made, conclusion=last)
    result = result_of(model, language=EN)
    assert [item["text"] for item in result["strengths"]] == ["You serve customers."]
    assert [item["title"] for item in result["findings"] if item["code"] == "vague_text"] == ["Say how you help"]
    assert result["summary"] == "You know how to serve customers."
    only_spanish = Conclusion(found=[], summary="Tienes más de un año con la caja.", priorities=[])
    assert result_of(ReviewModel(conclusion=only_spanish), language=EN)["summary"].startswith("Your CV")
    for system, prompt in model.prompts.values():
        assert not re.search(r"[áíóúñ]|tiemda|Calcula", system)
        assert "in English" in prompt.splitlines()[-1]


def test_the_last_call_finds_requirements_written_in_another_language():
    safety = replace(content("technician").certificates[0], name="Seguridad en trabajos eléctricos", issuer="Welding Institute")
    source = one_job("Electrician", "Instalé tableros.", certificates=(safety,))
    requirements = RoleRequirements(requirements=["Occupational safety protocols", "Welding", "Blueprint reading"])
    found = [
        {"requirement": "r1", "quote": "Seguridad en trabajos eléctricos"},
        {"requirement": "r2", "quote": "Welding Institute"},
        {"requirement": "r3", "quote": "Leo planos"},
        {"requirement": "r9", "quote": "Instalé tableros"},
    ]
    first = result_of(ReviewModel(requirements=requirements), source, EN)
    names = [f"f{number}" for number in range(1, 40)]
    conclusion = Conclusion(
        found=found, priorities=names[::-1],
        summary="You install panels. Your CV does not mention safety protocols. The fit is low. Explain your tasks better.",
    )  # fmt: skip
    model = ReviewModel(requirements=requirements, conclusion=conclusion)
    result = result_of(model, source, EN)
    assert (statuses(first), first["fit"]) == (["missing"] * 3, "low")
    assert (statuses(result), result["fit"]) == (["partial", "missing", "missing"], "low")
    assert result["summary"] == "You install panels. Explain your tasks better."
    solved = next(item["id"] for item in first["findings"] if "safety" in item["title"])
    assert solved not in [*result["priorities"], *(item["id"] for item in result["findings"])]
    assert "Seguridad en trabajos" in model.prompts["conclusion"][1] and "Welding Institute" not in model.prompts["conclusion"][1]


def test_the_fit_is_calculated_again_with_what_the_last_call_finds():
    requirements = RoleRequirements(requirements=["Uso de Excel", "Electricidad", "Planos"])
    made = analysis(matches=[("r1", "shown", QUOTE), ("r2", "shown", QUOTE)])
    source = one_job("Técnico", QUOTE, "Leí esquemas de cada obra.")
    assert result_of(ReviewModel(requirements=requirements, experience=made), source)["fit"] == "high"
    made = analysis(matches=[("r1", "shown", QUOTE)])
    last = Conclusion(found=[{"requirement": "r3", "quote": "Leí esquemas"}], summary="", priorities=[])
    assert result_of(ReviewModel(requirements=requirements, experience=made), source)["fit"] == "low"
    assert result_of(ReviewModel(requirements=requirements, experience=made, conclusion=last), source)["fit"] == "medium"


def test_a_match_with_a_false_quote_or_an_unknown_requirement_does_not_count():
    matches = [("r3", "shown", "Uso Excel todos los días"), ("r3", "shown", "de"), ("r9", "shown", QUOTE)]
    result = result_of(ReviewModel(experience=analysis(matches=matches)))
    assert result["requirements"][2]["status"] == "missing"


def test_strengths_need_a_quote_and_are_at_most_four():
    good = [("Ayuda.", quote) for quote in ("SQL", "Power BI", "Excel", "Data Analyst")]
    good = [(f"{quote} es útil", quote) for _, quote in good]
    repeated = [("Otra idea", "with SQL checks"), ("Excel es muy útil", "daily sales file")]
    made = analysis(strengths=[*good, *repeated, ("Ayuda.", "Liderazgo"), ("Ganaste 5 premios.", "SQL")])
    other = analysis(strengths=[("Python abre puertas", "Python")])
    result = result_of(ReviewModel(experience=made, background=other), "complete")
    assert [item["quote"] for item in result["strengths"]] == ["SQL", "Python", "Power BI", "Excel"]


def test_there_are_at_most_ten_findings_and_five_priorities():
    source = content("complete")
    words = [word.strip(".") for word in " ".join(source.jobs[0].bullets).split() if len(word) > 3]
    many = [problem(word, entry=None) for word in dict.fromkeys(words)]
    assert len(many) > 10
    result = result_of(ReviewModel(experience=analysis(problems=many), conclusion=invalid()), source)
    assert len(result["findings"]) == 10 and len(result["priorities"]) == 5


def test_the_requirements_are_clean_and_at_most_eight():
    evidence = CVEvidence(content("saleswoman"), ES)
    texts = ["- **Caja**.", "caja", "Tres años en ventas", *(f"Tarea {letter}" for letter in "abcdefghij")]
    cleaned = cleaned_requirements(texts, evidence)
    assert cleaned[0] == "Caja" and len(cleaned) == 8 and not any("Tres" in text for text in cleaned)


def rule(number, severity="suggestion"):
    review = review_content(content("almost_empty"), TODAY)
    return review.findings[0].model_copy(update={"id": f"rule-{number}", "severity": FindingSeverity(severity)})


def test_an_error_of_the_rules_never_leaves_the_priorities():
    findings = [*(rule(number) for number in range(15)), rule("e1", "error"), rule("e2", "error")]
    chosen = ["rule-3", "unknown", "rule-e2", "rule-3", *(f"rule-{number}" for number in range(4, 14))]
    result = final_priorities(chosen, findings)
    assert result[:3] == ["rule-e2", "rule-e1", "rule-3"] and len(result) == 5 == len(set(result))
    assert len(final_priorities([], [rule(number, "error") for number in range(12)])) == 12


def test_without_a_choice_the_order_is_severity_then_source():
    made = [rule(1), rule(2, "warning"), rule(3).model_copy(update={"source": FindingSource.ai, "severity": FindingSeverity.warning})]
    assert final_priorities([], [made[0], made[2], made[1]]) == ["rule-2", "rule-3", "rule-1"]


@pytest.mark.parametrize(
    ("statuses", "expected"),
    [
        (["missing"] * 7 + ["partial"], "low"),
        (["partial"] + ["missing"] * 7, "low"),
        (["shown"] * 3 + ["missing"] * 5, "medium"),
        (["missing"] * 5 + ["shown"] * 3, "low"),
        (["shown"] * 5 + ["missing"] * 3, "high"),
    ],
)
def test_the_fit_comes_from_the_requirements_and_the_first_ones_weigh_more(statuses, expected):
    assert fit_from_requirements([{"text": "a", "status": status} for status in statuses]) == expected


def test_a_summary_with_an_invented_figure_is_replaced():
    result = result_of(ReviewModel(conclusion=Conclusion(found=[], summary="Cumples el 80% del puesto.", priorities=[])))
    assert "80" not in result["summary"] and result["summary"].startswith("Tu CV")


def test_a_summary_loses_only_the_sentence_that_is_not_valid():
    def summary(text):
        return result_of(ReviewModel(conclusion=Conclusion(found=[], summary=text, priorities=[])))["summary"]

    good = "Muestras trato con clientes. Cuenta mejor tus inventarios."
    assert summary(f"{good} Cumples el 80% del puesto.") == good
    assert summary(f"{good} Cambia tu titular. Escribe «Supervisora de tienda».") == f"{good} Cambia tu titular."
    assert summary("Muy bien. Cumples el 80%.").startswith("Tu CV todavía muestra poco")


def test_a_cancelled_run_makes_no_more_calls():
    model = ReviewModel()
    cancelled = []

    def check():
        if cancelled:
            raise RunAbandonedError

    model.on_call = lambda name: cancelled.append(name) if name == "requirements" else None
    with pytest.raises(RunAbandonedError):
        run(model, check_active=check)
    assert model.calls == ["requirements"]


def test_all_the_calls_share_the_time_of_the_request():
    clock, model = Clock(), ReviewModel(experience=analysis(problems=[problem()]))

    def spend(name):
        clock.now += {"requirements": 100}.get(name, 0)

    model.on_call = spend
    result_of(model, clock=clock)
    assert model.limits["requirements"] == 210 and model.limits["conclusion"] == 140
    assert {model.limits[name] for name in ("presentation", "experience", "background")} == {110}


def test_without_time_there_are_no_more_calls():
    clock, model = Clock(), ReviewModel()
    model.on_call = lambda name: setattr(clock, "now", 208.0)
    with pytest.raises(AptumError, match=re.escape(NO_TIME)):
        run(model, clock=clock)
    assert model.calls == ["requirements"]


def test_the_key_the_model_and_the_contact_data_are_never_in_the_checkpoint():
    model = ReviewModel(experience=analysis(problems=[problem()]))
    model.api_key = KEY
    source = content("saleswoman")
    pausable, _ = run(model, source)
    saved = repr(pausable._saver.storage) + repr(pausable._saver.writes) + repr(pausable._saver.blobs)
    assert "requirements" in saved
    for secret in (KEY, "ReviewModel", source.phone, "Ejemplo"):
        assert secret not in saved
    pausable.erase()
    assert not pausable._saver.storage and not pausable._saver.writes and not pausable._saver.blobs
    context = AnalysisContext(model, source, ES, TODAY)
    assert "ReviewModel" not in repr(context) and source.phone not in repr(context)


PRIVATE = [
    "Rosa Quispe", "Sra. Quispe", "ROSA MARIA QUISPE HUAMAN", "rosa maría quispe", "Huamán", "rosaquispe", "912 345 678",
    "+51 912-345-678", "01 445 5566", "(01) 445-5566", "Tel: 445 5566", "900 000 000", "rosa.quispe @ example.com",
    "rosa@example.com", "rosaquispe.pe", "https://www.rosaquispe.pe/cv", "linkedin.com/in/rosaq", "@usuario", "DNI 12345678",
]  # fmt: skip
PUBLIC = [
    "S/ 912 345 678", "912 345 678 soles", "2019 - 2021", "2019-2021", "RUC 20123456789", "20123456789", "S/ 3,000", "40 000",
    "una rosa de la tienda", "ISO 9001:2015", "10 500 000", "del 01/02/2020", "Node.js", "12 345 clientes",
]  # fmt: skip


def private_source(text):
    source = content("complete")
    return replace(
        source, first_name="Rosa María", last_name="Quispe Huamán de la Cruz", phone="+51 900 000 000", target_role=f"Analista {text}",
        headline=f"Analista {text}", summary=f"Hago reportes de ventas para las tiendas de la zona. {text} Uso datos de cada local y los reviso cada semana.", link_urls=("https://www.rosaquispe.pe/",),
        skills=(*source.skills, text), jobs=tuple(replace(job, position=f"Analista {text}", company=text, bullets=(text, *job.bullets)) for job in source.jobs),
        projects=tuple(replace(item, name=text, description=text) for item in source.projects),
        studies=tuple(replace(item, field_of_study=text) for item in source.studies),
        certificates=tuple(replace(item, name=text) for item in source.certificates),
    )  # fmt: skip


def test_no_call_gets_personal_data():
    for private in PRIVATE:
        made = RoleRequirements(requirements=["Excel", f"Reportes para {private}"])
        strengths = analysis(strengths=[(f"Ayudas a {private}", "Hago reportes")])
        model = ReviewModel(requirements=made, presentation=strengths)
        result_of(model, private_source(private))
        assert len(model.prompts) == 6
        for name, (system, prompt) in model.prompts.items():
            prompt = prompt.split(">\n", 1)[1].rsplit("\n</", 1)[0]
            assert private.lower() not in prompt.lower() and DATA_RULE in system, (name, private)
            left = {"quispe", "huam", "912", "445", "example.com", "rosaq", "12345678"}
            assert not [part for part in left if part in prompt.lower()], (name, private)
    for public in PUBLIC:
        model = ReviewModel()
        result_of(model, private_source(public))
        assert public in json.loads(model.prompts["presentation"][1].split(">\n", 1)[1].rsplit("\n</", 1)[0])["summary"], public


def test_cutting_a_text_never_leaves_a_piece_of_personal_data():
    for private in ("Quispe", "rosa.quispe@example.com", "912 345 678", "DNI 12345678"):
        for inside in range(1, len(private)):
            before = ("Hago reportes. " * 40)[: MAX_COMPACT_PASSAGE - inside - 1]
            source = replace(private_source(""), summary=f"{before} {private}")
            [text] = [text for text in CVEvidence(source, ES).compact_text() if text.startswith(before)]
            assert text.removeprefix(before).strip() in "[…]", (private, inside)


def test_strange_long_texts_are_hidden_without_getting_stuck():
    personal_data = PersonalData(private_source(""))
    for piece in ("a", "a-", "a.", "a@", "@a-", "9 ", "tel ", "rosa ", "rosa a ", " ", "S/ ", "912345678 ", "rosaquispe.pe/"):
        personal_data.hide(piece * (100_000 // len(piece)))
    assert personal_data.hide(f"{'a' * 100_000} rosa@example.com").endswith("a […]")


def test_a_hidden_text_can_be_quoted_and_the_mark_never_reaches_the_person():
    source = private_source("Soy Rosa Quispe y vendo ropa.")
    made = [
        problem("Soy […] y vendo ropa", entry=None),
        problem("Hago reportes", entry=None, detail="Escribe tu nombre en lugar de […]."),
        problem("Uso […] datos", entry=None),
    ]
    conclusion = Conclusion(found=[], summary="Hola, [...]. Muestras buenos reportes de ventas.", priorities=[])
    result = result_of(ReviewModel(presentation=analysis(problems=made), conclusion=conclusion), source)
    quotes = [item["quote"] for item in result["findings"] if item["quote"]]
    assert quotes == ["Soy Rosa Quispe y vendo ropa"]
    assert result["summary"] == "Muestras buenos reportes de ventas."
    assert "[…]" not in json.dumps(result, ensure_ascii=False) and "[...]" not in json.dumps(result)


def test_each_call_gets_only_its_part():
    model = ReviewModel()
    result_of(model, "saleswoman")
    for _, prompt in model.prompts.values():
        assert "Lima" not in prompt
        tags = re.findall(r"^<(data-[0-9a-f]{16})>$", prompt, re.MULTILINE)
        assert len(tags) == 1 and f"\n</{tags[0]}>\n\nWrite every text of the answer in Spanish" in prompt
        json.loads(prompt.split(f"<{tags[0]}>\n", 1)[1].rsplit("\n</", 1)[0])
    assert QUOTE in model.prompts["experience"][1] and QUOTE not in model.prompts["background"][1]
    assert "empty phrase" in model.prompts["experience"][1]


def test_a_long_cv_is_cut_and_says_so():
    source = content("technician")
    source = replace(source, jobs=tuple(replace(source.jobs[0], id=number, position=f"Puesto {number}x") for number in range(1, 20)))
    model = ReviewModel()
    result = result_of(model, source)
    assert LONG_CV_NOTICE in result["notices"]
    assert "Puesto 12x" in model.prompts["experience"][1] and "Puesto 13x" not in model.prompts["experience"][1]


@pytest.mark.parametrize("language", TextLanguage)
def test_the_prompts_have_no_empty_slots(language):
    for section in AnalysisSection:
        system, _ = section_prompts(section, language, {})
        assert not re.search(r"\{\w+\}", system)
        assert "ATS" not in system


@pytest.mark.parametrize("schema", [RoleRequirements, SectionAnalysis, Conclusion])
def test_the_schemas_are_portable(schema):
    text = json.dumps(portable_schema(schema))
    assert "maxItems" not in text and "pattern" not in text


def test_the_headline_never_becomes_the_target_role():
    def headline(detail, **changes):
        source = replace(content("saleswoman"), headline="Ventas", target_role="Asistente administrativa", **changes)
        made = problem("Ventas", entry=None, detail=detail)
        return "vague_text" in [item["code"] for item in result_of(ReviewModel(presentation=analysis(problems=[made])), source)["findings"]]

    assert headline("Escribe «Vendedora con manejo de caja».")
    for detail in ("Escribe «Asistente administrativa».", "Escribe «Asistente con experiencia en caja»."):
        assert not headline(detail)
        worked = replace(content("saleswoman").jobs[0], position="Asistente Administrativo")
        assert headline(detail, jobs=(worked,))


def test_a_quote_points_to_the_right_field():
    source = replace(content("saleswoman"), headline="Vendedora")
    for field, expected in ((None, "headline"), ("headline", "headline"), ("summary", "summary"), ("bullets", "headline")):
        made = problem("Vendedora", entry=None, field=field)
        assert result_of(ReviewModel(presentation=analysis(problems=[made])), source)["findings"][0]["field"] == expected


def test_misspellings_are_grouped_and_leave_out_names_and_correct_words():
    bullets = ("Responsable de todo, hise de todo un poko en la tiemda con Yapeo.", "COORDINACION de caseritos.")
    source = content("saleswoman")
    source = replace(source, headline="Bendedora", jobs=(replace(source.jobs[0], bullets=bullets),))
    wrong = [
        ("hise", "hice"), ("poko", "poco"), ("tiemda", "tienda"), ("Yapeo", "Llapeo"), ("COORDINACION", "COORDINACIÓN"),
        ("caseritos", "clientes"), ("inventado", "inventada"), ("Caja", "Cajas"),
    ]  # fmt: skip
    model = ReviewModel(experience=analysis(misspellings=wrong), presentation=analysis(misspellings=[("Bendedora", "Vendedora")]))
    result = result_of(model, source)
    found = [item for item in result["findings"] if item["code"] == "spelling"]
    assert [(item["section"], item["field"]) for item in found] == [("experience", "functions"), ("header", "headline")]
    assert found[0]["detail"] == "Corrige la ortografía: hise → hice, poko → poco, tiemda → tienda."
    assert found[0]["quote"] == bullets[0] and found[0]["entry_id"] == 1


def test_misspellings_open_the_place_that_has_them():
    job = content("saleswoman").jobs[0]
    texts = {1: "Atendí la caja.", 2: "Limpié la tiemda.", 3: "Hise pan y barrí la tiemda.", 4: "Vendí en la tiemda."}
    source = replace(content("saleswoman"), jobs=tuple(replace(job, id=key, bullets=(text,)) for key, text in texts.items()))
    source = replace(source, summary="Trabajo en una tiemda grande con clientes.")
    wrong = [("tiemda", "tienda"), ("Hise", "Hice")]
    made = {name: analysis(misspellings=wrong) for name in ("presentation", "experience")}
    result = result_of(ReviewModel(**made, conclusion=invalid()), source)
    found = [item for item in result["findings"] if item["code"] == "spelling"]
    assert [(item["section"], item["entry_id"]) for item in found] == [("experience", 3), ("summary", None), ("experience", 2)]
    assert [item["quote"] for item in found] == [texts[3], source.summary, texts[2]]
    assert len({item["id"] for item in found} & set(result["priorities"])) == 1


def test_a_good_cv_gets_few_suggestions_and_the_tasks_of_the_role_are_on_target():
    source = replace(content("saleswoman"), target_role="Vendedora de tienda")
    shown = [(f"r{number}", "shown", QUOTE) for number in range(1, 4)]
    many = [problem(quote) for quote in ("clientes al día", "elegir tallas", "cierre del turno")]
    result = result_of(ReviewModel(experience=analysis(matches=shown, problems=many)), source)
    assert result["fit"] == "high" and [item["code"] for item in result["findings"]] == ["vague_text", "requirement_not_shown"]
    off_target = ReviewModel(experience=analysis(problems=[problem(kind="off_target")]))
    for role, expected in (("Vendedora de tienda", False), ("Contadora", True)):
        found = result_of(off_target, replace(source, target_role=role))["findings"]
        assert ("off_target_text" in [item["code"] for item in found]) is expected


def test_words_of_peru_are_not_a_problem():
    made = problem(detail="Esa palabra no se entiende fuera del Perú.")
    for role, expected in (("Supervisora", False), ("Supervisora en el extranjero", True)):
        result = result_of(ReviewModel(experience=analysis(problems=[made])), replace(content("saleswoman"), target_role=role))
        assert ("vague_text" in [item["code"] for item in result["findings"]]) is expected


def test_strengths_are_real_and_each_one_is_about_another_skill():
    source = content("complete")
    source = replace(source, summary="Persona proactiva. I use Excel every day.")
    top = analysis(strengths=[("Eres proactiva.", "Persona proactiva"), ("Calculó el IGV.", "every day"), ("Haberte usado Excel.", "Excel every"), ("Usas Excel a diario.", "I use Excel every day")])
    background = analysis(strengths=[("Hablas español.", "Spanish Native"), ("Python te sirve.", "Python")])
    jobs = analysis(strengths=[("Preparas reportes en Excel.", "daily sales file")])
    model = ReviewModel(presentation=top, background=background, experience=jobs)
    assert [item["quote"] for item in result_of(model, source)["strengths"]] == ["daily sales file", "Python"]
    asked = replace(source, target_role="Asesor en español")
    assert "Spanish Native" in [item["quote"] for item in result_of(model, asked)["strengths"]]


def test_the_names_of_the_catalogs_are_not_a_problem():
    made = [problem(quote, entry=entry) for quote, entry in (("Secundaria completa", "studies-1"), ("Caja", None), ("Spanish Native", None))]
    result = result_of(ReviewModel(background=analysis(problems=made)))
    assert {item["code"] for item in result["findings"]} == {"requirement_not_shown"}


def test_the_texts_are_kind():
    evidence = CVEvidence(content("saleswoman"), ES)
    for text in ("Esto no aporta nada.", "Quítalo del CV.", "Conviene eliminar esta frase.", "Remove it.", "No aporta a la venta."):
        assert evidence.written(text, 100) is None
    assert evidence.written("Cuenta qué hiciste en cada turno.", 100)


def test_a_part_knows_the_rest_and_everything_it_gets_can_be_quoted():
    source, model = content("complete"), ReviewModel()
    result_of(model, source)

    def sent(name):
        return json.loads(model.prompts[name][1].split(">\n", 1)[1].rsplit("\n</", 1)[0])

    rest = sent("projects")["rest_of_cv"]
    assert rest["jobs"][1] == {"position": "Reporting Assistant", "years": "2020 - 2022"} and "projects" not in rest
    assert rest["studies"] == [{"title": "Bachiller, Statistics", "end_year": 2019, "status": "finished"}]
    evidence = CVEvidence(source, ES)
    for part in AnalysisSection:
        data = {key: value for key, value in sent(part.value).items() if key not in ("target_role", "requirements", "rest_of_cv", "already_found")}
        entries = [item for value in data.values() for item in (value if isinstance(value, list) else [value])]
        for entry in entries:
            values = [value for key, value in entry.items() if key not in ("entry", "start", "end", "end_year", "status")] if isinstance(entry, dict) else [entry]
            for text in (text for value in values for text in (value if isinstance(value, list) else [value])):
                assert evidence.find_quote(text, part), text


def test_the_requirements_of_a_role_are_asked_once_for_each_user_and_model():
    memory, owner = RequirementsMemory(max_roles=2, seconds=10, clock=(clock := Clock())), (1, "openai", "small")

    def calls(owner=owner, role="Supervisora de tienda", language=ES):
        model = ReviewModel()
        source = replace(content("saleswoman"), target_role=role)
        context = AnalysisContext(model, source, language, TODAY, memory=memory, owner=owner)
        PausableRun(analysis_graph()).start(initial_state(), context)
        return model.calls.count("requirements")

    assert [calls(), calls(role=" supervisora  de TIENDA "), calls(language=EN)] == [1, 0, 1]
    assert [calls((2, "openai", "small")), calls()] == [1, 1]
    clock.now = 10
    assert calls() == 1


def test_optional_findings_are_not_priorities():
    source = content("student")
    assert "missing_experience" in {item.code for item in review_content(source, TODAY).findings}
    result = result_of(ReviewModel(conclusion=invalid()), source)
    assert "missing_experience" not in result["priorities"]
    gap = rule("gap").model_copy(update={"code": "experience_gap"})
    assert final_priorities(["rule-gap", "rule-1"], [gap, rule(1)]) == ["rule-1"]
