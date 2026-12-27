from datetime import date

from support.factories import base_cv, cv_skill, experience

from aptum_api.modules.cv_export.ats.skills import select_skills, skill_lines


def _names(selected) -> list[str]:
    return [s.name for s in selected]


def test_without_evidence_order_is_alphabetical_and_capped_at_25():
    skills = [cv_skill(f"Skill {i:02d}") for i in reversed(range(30))]
    assert _names(select_skills(skills)) == [f"Skill {i:02d}" for i in range(25)]


def test_recently_used_skills_come_first():
    cv = base_cv()
    names = _names(select_skills(cv.skills, experiences=cv.experiences))
    assert names == [
        "OpenAI API", "Python", "RAG", "AWS", "Docker", "FastAPI", "Swift", "Excel", "Hexagonal Architecture",
    ]


def test_recency_beats_alphabetical():
    old = experience("Dev", "A", date(2015, 1, 1), date(2016, 1, 1), [], skills=["Ada"])
    new = experience("Dev", "B", date(2022, 1, 1), None, [], skills=["Zig"])
    skills = [cv_skill("Ada"), cv_skill("Zig")]
    assert _names(select_skills(skills, experiences=[old, new])) == ["Zig", "Ada"]


def test_inactive_experiences_are_not_evidence():
    hidden = experience("Dev", "A", date(2022, 1, 1), None, [], skills=["Zig"], is_active=False)
    skills = [cv_skill("Zig"), cv_skill("Ada")]
    assert _names(select_skills(skills, experiences=[hidden])) == ["Ada", "Zig"]


def test_offer_relevant_skills_come_first_then_evidence():
    cv = base_cv()
    offer = "AI Engineer. Must have AWS, retrieval-augmented generation and Python. Nice: Swift."
    names = _names(select_skills(cv.skills, offer, cv.experiences))
    assert names[:4] == ["Python", "RAG", "AWS", "Swift"]
    assert names[4:] == ["OpenAI API", "Docker", "FastAPI", "Excel", "Hexagonal Architecture"]


def test_never_adds_skills_that_are_not_in_the_cv():
    cv = base_cv()
    offer = "Kubernetes, Terraform, LangChain, Go, Rust, PostgreSQL, Kafka and Python."
    names = set(_names(select_skills(cv.skills, offer, cv.experiences)))
    assert names <= {ps.skill.name for ps in cv.skills}
    assert "Kubernetes" not in names and "LangChain" not in names


def test_offer_with_many_skills_keeps_relevant_within_limit():
    skills = [cv_skill(f"Tool{i:02d}") for i in range(40)]
    offer = " ".join(f"Tool{i}" for i in range(30, 40))
    names = _names(select_skills(skills, offer))
    assert len(names) == 25
    assert names[:10] == [f"Tool{i}" for i in range(30, 40)]


def test_ambiguous_words_do_not_count_as_skill_mentions():
    skills = [cv_skill("Go"), cv_skill("Swift"), cv_skill("Python")]
    selected = select_skills(skills, "Join the rest of the team, go live fast with a swift delivery, Python.")
    assert [s.name for s in selected if s.offer_relevant] == ["Python"]


def test_duplicate_skill_names_are_listed_once():
    skills = [cv_skill("Docker"), cv_skill("docker")]
    assert len(select_skills(skills)) == 1


def test_one_line_per_category_in_fixed_order():
    cv = base_cv()
    lines = [line.render() for line in skill_lines(select_skills(cv.skills, experiences=cv.experiences))]
    assert lines == [
        "LLMs & AI: OpenAI API, RAG",
        "Backend: Python, FastAPI",
        "Cloud & DevOps: AWS, Docker",
        "Architecture: Hexagonal Architecture",
        "Mobile: Swift",
        "Other: Excel",
    ]


def test_selected_skill_carries_its_stored_category():
    skill = cv_skill("Python", category="LLMs & AI")
    assert select_skills([skill])[0].category.name == "LLMs & AI"


def test_dotnet_does_not_match_the_word_net():
    from aptum_api.modules.cv_export.ats.text import TextIndex
    assert not TextIndex("Strong focus on net income").find(".NET")
    assert TextIndex("Backend in C# and .NET 8").find(".NET")


def test_other_is_the_last_line_even_before_any_category():
    skills = [cv_skill("Excel", category="Other"), cv_skill("Swift", category="Mobile")]
    assert [line.render() for line in skill_lines(select_skills(skills))] == ["Mobile: Swift", "Other: Excel"]
    assert select_skills([cv_skill("Excel", category="Other")])[0].category is None


def test_skills_print_in_the_users_order_inside_their_category_line():
    skills = [
        cv_skill("Alpha", category="Backend", position=3),
        cv_skill("Beta", category="Backend", position=1),
        cv_skill("Gamma", category="Backend", position=2),
    ]
    lines = skill_lines(select_skills(skills))
    assert [line.names for line in lines] == [("Beta", "Gamma", "Alpha")]
