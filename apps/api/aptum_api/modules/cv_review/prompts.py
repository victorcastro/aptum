from typing import Any

from aptum_api.ai.prompting import DATA_RULE, LANGUAGES, SPANISH_STYLE, tagged_data
from aptum_api.common.enums import TextLanguage
from aptum_api.modules.cv_review.schemas import MAX_REQUIREMENTS, AnalysisSection

SECTION_NAMES = {
    AnalysisSection.presentation: "the headline and the summary at the top",
    AnalysisSection.experience: "the jobs",
    AnalysisSection.projects: "the projects",
    AnalysisSection.background: "the studies, certifications, skills and languages",
}

STYLE = """Write in {language}, whatever the language of the data is, for a person who is not an expert in CVs. Speak to \
them in a direct and friendly way, with short sentences and common words. No praise without a reason, clichés, headings, \
lists, links, Markdown or emojis. Be always kind: say what to do to improve, never that something is useless, adds \
nothing or must be removed. "[…]" is private data that was hidden on purpose: never write it or talk about it. {spanish_style}"""

EXAMPLES = {
    TextLanguage.es: {
        "spanish_style": SPANISH_STYLE,
        "strength_examples": """Write "Calculas el IGV" or "Usaste comprobantes", never "Calculó el IGV", "Calcula el IGV" \
or "Haber usado comprobantes". Be careful with irregular verbs: "soldar" gives "sueldas".""",
        "misspelled_examples": '"hise" or "tiemda"',
    },
    TextLanguage.en: {
        "spanish_style": "",
        "strength_examples": 'Write "You prepare invoices" or "You used Excel", never "Prepared invoices" or "Having used Excel".',
        "misspelled_examples": '"recieved" or "custommer"',
    },
}
OUTPUT_LANGUAGE = "Write every text of the answer in {}, whatever the language of the data is. Only the quotes keep their language."

HEADLINE_RULE = """The headline says what the person is or knows how to do today, never the job they want. Never tell \
them to use target_role, or a job that is not in their jobs, as the headline or to introduce themselves with it. A \
better headline joins their real job or studies with real skills that help for target_role."""

REQUIREMENTS_PROMPT = """You know what companies usually ask for when they hire for a job.

{data_rule}

target_role is the job that a person wants. List what most job offers for it ask for.
- Return between 5 and {max_requirements} requirements, the most important first.
- Each one is a short noun phrase of at most 6 words that completes "experience with ...", such as a task, a tool, a \
knowledge or a language. Name one thing in each: never join two with "and" or a slash.
- Do not write years, amounts or any other number.
- Do not include vague personal qualities, such as being responsible or proactive.
- Never include age, gender, looks, photo, nationality, marital status, children, religion or health.
- Include only what is common for the job. Leave out what only some companies ask for.
- When the role has a level, such as assistant or manager, adapt the requirements to it.
- When target_role is not a job, return an empty list.
- {style}
"""

SECTION_PROMPT = """You review one part of a CV: {section}. The person wants the job in target_role, and requirements is \
what that job usually asks for. rest_of_cv is a short view of the other parts: use it only to understand this one, and \
never quote it or review it. Other people review those parts, so never say that something is missing from the CV.

{data_rule}

matches: the requirements that this part shows.
- requirement is the id of the requirement. status is "shown" when the text clearly proves it, and "partial" when it \
names only a part of it.
- quote is the fragment that proves it by itself: a person who reads only the quote must agree. Leave out the \
requirement when you have to suppose something, when the task only might include it, or when it is only a similar field.
- The same task with other words, or in another language, counts.
- When you hesitate between "partial" and leaving it out, leave it out.

strengths: up to 2 things in this part that help the person to get target_role. text says in one sentence why it helps, and always speaks to the person as "you". {strength_examples} \
Each one is about a different skill and has a different quote. Choose what the person did or knows, never empty qualities, \
such as being proactive or working under pressure, and never a native language, except when target_role asks for it. When this part shows none of the requirements, look for one \
real skill or task that also helps in target_role and say why; return none only when there is none.

problems: up to 4 parts of the text that really make it harder to get target_role, the most important first. Do not look \
for defects: when the text says clearly what the person did, return an empty list, which is the usual answer for a good CV.
- kind is "vague" when the text does not let the reader know what the person did, "unclear" when it is hard to \
understand, and "off_target" when its connection with target_role is real but the text does not show it. Before you \
choose "off_target", check that the subject of the text has nothing to do with the usual tasks of target_role: accounts, \
costs and invoices, for example, belong to the same field. The normal tasks of a trade, such as measuring, preparing a \
quote, buying material or cleaning the workshop, are never "off_target". Another kind of job is not a problem by itself.
- severity is "warning" when it clearly hurts the application and "suggestion" when it is only an improvement.
- entry is the entry of the data that has the text, or null when the data has no entries. field is the name of the \
data where the quote is, such as headline, summary or bullets.
- The names of degrees, institutions, companies, skills and languages come from a list, so they are never a problem.
- Studies with the status "finished" are finished: never call the person a student because of them.
- The CV is for Peru, except when target_role says something else. Never criticise a word of Peru because it is not \
understood in other countries; you can suggest a more professional word.
- title says the problem in at most 8 words. detail says in one or two sentences what to do.
- already_found are problems that the person already knows. Do not repeat them.
- Spelling is not a problem of this list. Do not look for small improvements.

misspellings: the words of the texts with a clear spelling mistake, such as {misspelled_examples}. Check every entry and every \
bullet one by one, from the first to the last, and do not stop when you find mistakes in one of them. Up to 6 for each entry.
- entry is the entry that has the word, or null when the data has no entries.
- written is the wrong word exactly as it is in the data, and correct is the same word well written.
- Only mistakes that any dictionary confirms. Never include names of people, companies, places, brands or products, \
technical terms, words in another language, words of Peru that are correct there, a different style, or capital letters \
without an accent mark.

Rules for everything:
- Every quote is an exact fragment of the data, of 2 to 20 words, copied without changes. For a skill, a language or a \
name, copy it whole.
- {headline_rule}
- Never tell the person to add something that you do not know they have. When a detail would help, say it with a \
condition, such as "if you used ..., say it".
- Never invent facts, and never write a number that is not in the data.
- Never mention age, gender, looks, photo, nationality, marital status, children, religion, health or the time between \
jobs.
- {style}
"""

CONCLUSION_PROMPT = """You close the review of a CV. The person wants the job in target_role.

{data_rule}

- found: cv has the texts of the CV, and requirements_to_find are the requirements that nobody has found in it yet. Look \
for each one, also with other words or in another language: a certificate about working safely with electricity, in \
any language, shows "occupational safety protocols". Return only the ones that the CV really shows, with requirement as its id and quote as the \
exact fragment of 2 to 20 words of cv that proves it, copied without changes or translation. When you have to suppose \
something, leave it out.
- summary: two or three sentences. Say what helps the person most for the role today and what to improve first. Never say \
how high or low the fit is, how much of what the role asks for the CV shows, or which requirements are missing.
- Start with a real strength of the person that also helps in target_role, if strengths has one, and be encouraging \
without promising anything.
- {headline_rule}
- priorities: up to {max_priorities} ids of findings, the ones that the person should solve first. Put first the errors, \
then what helps most to get target_role. When two findings are about the same thing, choose only the most useful one. \
Never write an id that is not in findings.
- Never tell the person to add something that you do not know they have; say it with a condition.
- Do not write numbers, scores, percentages or ids in the summary, and never promise a result.
- Never mention age, gender, looks, photo, nationality, marital status, children, religion, health or the time between \
jobs.
- {style}
"""


def _system(template: str, language: TextLanguage, **values: Any) -> str:
    examples = EXAMPLES[language]
    style = STYLE.format(language=LANGUAGES[language], **examples).strip()
    return template.format(data_rule=DATA_RULE, headline_rule=HEADLINE_RULE, style=style, **examples, **values)


def _message(language: TextLanguage, data: dict[str, Any]) -> str:
    return f"{tagged_data(data)}\n\n{OUTPUT_LANGUAGE.format(LANGUAGES[language])}"


def requirements_prompts(language: TextLanguage, data: dict[str, Any]) -> tuple[str, str]:
    system = _system(REQUIREMENTS_PROMPT, language, max_requirements=MAX_REQUIREMENTS)
    return system, _message(language, data)


def section_prompts(section: AnalysisSection, language: TextLanguage, data: dict[str, Any]) -> tuple[str, str]:
    return _system(SECTION_PROMPT, language, section=SECTION_NAMES[section]), _message(language, data)


def conclusion_prompts(max_priorities: int, language: TextLanguage, data: dict[str, Any]) -> tuple[str, str]:
    return _system(CONCLUSION_PROMPT, language, max_priorities=max_priorities), _message(language, data)
