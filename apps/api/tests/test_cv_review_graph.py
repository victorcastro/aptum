import json
import re
from dataclasses import replace

import pytest
from cv_review_model import ReviewModel
from cv_review_samples import TODAY, content
from fake_model import invalid

from aptum_api.ai.json_schema import portable_schema
from aptum_api.ai.pending import RunAbandonedError
from aptum_api.ai.prompting import DATA_RULE
from aptum_api.ai.providers import ProviderError
from aptum_api.ai.runtime import PausableRun
from aptum_api.common.enums import TextLanguage
from aptum_api.core.exceptions import AptumError
from aptum_api.modules.cv_review.checks import (
    CVEvidence,
    cleaned_requirements,
    final_priorities,
    reasonable_fit,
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
from aptum_api.modules.cv_review.prompts import section_prompts
from aptum_api.modules.cv_review.review import review_content
from aptum_api.modules.cv_review.schemas import (
    AnalysisSection,
    FindingSeverity,
    FindingSource,
    Fit,
)

KEY = "sk-synthetic-secret"
SECTIONS = ["presentation", "experience", "projects", "background"]
ES, EN = TextLanguage.es, TextLanguage.en
QUOTE = "Cuadro la caja al cierre del turno."


class Clock:
    now = 0.0

    def __call__(self):
        return self.now


def problem(quote=QUOTE, **changes):
    return {
        "kind": "vague", "severity": "suggestion", "entry": "job-1", "quote": quote, "title": "Falta contexto",
        "detail": "Di con qué herramienta lo haces, si usas alguna.", **changes,
    }  # fmt: skip


def analysis(matches=(), strengths=(), problems=()):
    return SectionAnalysis(
        matches=[{"requirement": requirement, "status": status, "quote": quote} for requirement, status, quote in matches],
        strengths=[{"text": text, "quote": quote} for text, quote in strengths],
        problems=list(problems),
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
        conclusion=Conclusion(fit="medium", summary="Muestras trato con clientes.", priorities=["f7", "f1", "f7", "f99"]),
    )
    result = result_of(model)
    assert model.calls[0] == "requirements" and model.calls[-1] == "conclusion"
    assert sorted(model.calls[1:-1]) == ["background", "experience", "presentation"]
    assert result["strengths"] == [
        {"text": "Ya tratas con clientes todos los días.", "quote": "Atiendo a 40 clientes al día"}
    ]
    assert [item["status"] for item in result["requirements"]] == ["shown", "shown", "missing", "missing"]
    assert (result["fit"], result["summary"], result["notices"]) == ("medium", "Muestras trato con clientes.", [])
    assert [item["code"] for item in result["findings"]] == ["requirement_not_shown", "requirement_not_shown"]
    ids = {item["id"] for item in [*result["findings"], *result["review"]["findings"]]}
    assert len(result["priorities"]) == 2 and set(result["priorities"]) <= ids


def test_the_review_is_the_same_as_the_one_of_the_rules_and_ai_never_changes_it():
    expected = review_content(content("saleswoman"), TODAY).model_dump(mode="json")
    model = ReviewModel(
        experience=analysis(problems=[problem(entry=None, quote="Vendedora")]),
        conclusion=Conclusion(fit="high", summary="Todo está muy bien.", priorities=[]),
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
    assert FAILED_SECTIONS_NOTICE in result["notices"] and result["fit"] == "medium"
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
    assert result["priorities"] == [item["id"] for item in findings]


def test_there_is_no_fit_when_the_conclusion_and_a_section_failed():
    result = result_of(ReviewModel(presentation=invalid(), conclusion=invalid()))
    assert result["fit"] is None and result["notices"] == [FAILED_SECTIONS_NOTICE, NO_FIT_NOTICE] and result["summary"]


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


def test_a_problem_that_repeats_a_rule_is_discarded():
    result = result_of(ReviewModel(experience=analysis(problems=[problem()])))
    assert any(item["code"] == "filler_phrase" and item["entry_id"] == 1 for item in result["review"]["findings"])
    assert "vague_text" not in [item["code"] for item in result["findings"]]


def test_what_the_cv_already_says_is_not_missing():
    requirements = RoleRequirements(requirements=["Excel", "Inventarios", "Atención al cliente", "Contabilidad de costos"])
    result = result_of(ReviewModel(requirements=requirements), "saleswoman")
    assert [item["status"] for item in result["requirements"]] == ["missing", "partial", "partial", "missing"]
    not_shown = [item for item in result["findings"] if item["code"] == "requirement_not_shown"]
    assert [item["title"] for item in not_shown] == [
        "Tu CV no muestra: Excel", "Tu CV no muestra: Contabilidad de costos",
    ]  # fmt: skip
    assert all(item["detail"].startswith("Si tienes experiencia") for item in not_shown)


def test_a_match_with_a_false_quote_or_an_unknown_requirement_does_not_count():
    matches = [("r3", "shown", "Uso Excel todos los días"), ("r9", "shown", QUOTE)]
    result = result_of(ReviewModel(experience=analysis(matches=matches)))
    assert result["requirements"][2]["status"] == "missing"


def test_strengths_need_a_quote_and_are_at_most_four():
    good = [("Ayuda.", quote) for quote in ("SQL", "Power BI", "Excel", "Data Analyst")]
    made = analysis(strengths=[*good, ("Ayuda.", "Liderazgo"), ("Ganaste 5 premios.", "SQL")])
    result = result_of(ReviewModel(experience=made, background=analysis(strengths=[("Ayuda.", "Python")])), "complete")
    assert [item["quote"] for item in result["strengths"]] == ["SQL", "Python", "Power BI", "Excel"]


def test_there_are_at_most_ten_findings_and_ten_priorities():
    source = content("complete")
    words = [word.strip(".") for word in " ".join(source.jobs[0].bullets).split() if len(word) > 3]
    many = [problem(word, entry=None) for word in dict.fromkeys(words)]
    assert len(many) > 10
    result = result_of(ReviewModel(experience=analysis(problems=many), conclusion=invalid()), source)
    assert len(result["findings"]) == 10 and len(result["priorities"]) == 10


def test_the_requirements_are_clean_and_at_most_eight():
    evidence = CVEvidence(content("saleswoman"), ES)
    texts = ["- **Caja**.", "caja", "Tres años en ventas", *(f"Tarea {letter}" for letter in "abcdefghij")]
    cleaned = cleaned_requirements(texts, evidence)
    assert cleaned[0] == {"id": "r1", "text": "Caja"} and len(cleaned) == 8
    assert not any("Tres" in item["text"] for item in cleaned)


def rule(number, severity="suggestion"):
    review = review_content(content("almost_empty"), TODAY)
    return review.findings[0].model_copy(update={"id": f"rule-{number}", "severity": FindingSeverity(severity)})


def test_an_error_of_the_rules_never_leaves_the_priorities():
    findings = [*(rule(number) for number in range(15)), rule("e1", "error"), rule("e2", "error")]
    chosen = ["rule-3", "unknown", "rule-e2", "rule-3", *(f"rule-{number}" for number in range(4, 14))]
    result = final_priorities(chosen, findings)
    assert result[:3] == ["rule-e2", "rule-e1", "rule-3"] and len(result) == 10 == len(set(result))
    assert len(final_priorities([], [rule(number, "error") for number in range(12)])) == 12


def test_without_a_choice_the_order_is_severity_then_source():
    made = [rule(1), rule(2, "warning"), rule(3).model_copy(update={"source": FindingSource.ai, "severity": FindingSeverity.warning})]
    assert final_priorities([], [made[0], made[2], made[1]]) == ["rule-2", "rule-3", "rule-1"]


@pytest.mark.parametrize(
    ("proposed", "statuses", "expected"),
    [("high", ["missing"] * 4, "medium"), ("low", ["shown"] * 4, "medium"), ("high", ["shown", "missing"], "high")],
)
def test_the_fit_cannot_contradict_the_requirements(proposed, statuses, expected):
    assert reasonable_fit(Fit(proposed), [{"text": "a", "status": status} for status in statuses]) == expected


def test_a_summary_with_an_invented_figure_is_replaced():
    result = result_of(ReviewModel(conclusion=Conclusion(fit="low", summary="Cumples el 80% del puesto.", priorities=[])))
    assert "80" not in result["summary"] and result["summary"].startswith("Tu CV")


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


def test_each_call_gets_only_its_part_and_no_personal_data():
    summary = "Soy Rosa Ejemplo. Escríbeme a rosa@example.com, al 900 000 000 o en https://example.com/rosa. Vendo ropa."
    source = replace(content("saleswoman"), summary=summary, email="rosa@example.com")
    model = ReviewModel()
    result_of(model, source)
    for name, (system, prompt) in model.prompts.items():
        for private in ("Rosa", "rosa@", "900 000", "+51", "example.com", "Lima"):
            assert private not in prompt, (name, private)
        assert DATA_RULE in system
        tags = re.findall(r"^<(data-[0-9a-f]{16})>$", prompt, re.MULTILINE)
        assert len(tags) == 1 and prompt.endswith(f"</{tags[0]}>")
        json.loads(prompt.split(f"<{tags[0]}>\n", 1)[1].rsplit("\n</", 1)[0])
    assert "Vendo ropa" in model.prompts["presentation"][1]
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
