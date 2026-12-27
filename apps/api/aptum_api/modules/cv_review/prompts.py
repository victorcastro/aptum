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
lists, links, Markdown or emojis. {spanish_style}"""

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
what that job usually asks for. Other people review the other parts, so never say that something is missing from the CV.

{data_rule}

matches: the requirements that this part shows.
- requirement is the id of the requirement. status is "shown" when the text clearly proves it, and "partial" when it \
shows only something close or a small part of it.
- quote is the fragment that proves it. Leave out the requirements that this part does not show.
- Be fair with the words: the same task with other words, or in another language, counts.

strengths: up to 2 things in this part that help the person to get target_role. text says in one sentence why it helps. \
Return none when nothing stands out.

problems: up to 4 parts of the text that the person should improve to get target_role, the most important first.
- kind is "vague" when the text does not let the reader know what the person did, "unclear" when it is hard to \
understand, and "off_target" when it takes space from what matters for target_role or does not show its connection.
- severity is "warning" when it clearly hurts the application and "suggestion" when it is only an improvement.
- entry is the entry of the data that has the text, or null when the data has no entries.
- title says the problem in at most 8 words. detail says in one or two sentences what to do.
- already_found are problems that the person already knows. Do not repeat them.
- Return none when the text is good. Do not look for small improvements.

Rules for everything:
- Every quote is an exact fragment of the data, of 2 to 20 words, copied without changes. For a skill, a language or a \
name, copy it whole.
- Never tell the person to add something that you do not know they have. When a detail would help, say it with a \
condition, such as "if you used ..., say it".
- Never invent facts, and never write a number that is not in the data.
- Never mention age, gender, looks, photo, nationality, marital status, children, religion, health or the time between \
jobs.
- {style}
"""

CONCLUSION_PROMPT = """You close the review of a CV. The person wants the job in target_role.

{data_rule}

- fit: "high" when the CV shows most of the requirements, above all the first ones; "medium" when it shows some of them; \
"low" when it shows few or none. Use only requirements, strengths and findings. A requirement that is "missing" may be \
something that the person has but did not write.
- summary: two or three sentences. Say how the CV fits the role today, what helps most and what to improve first.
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
    style = STYLE.format(language=LANGUAGES[language], spanish_style=SPANISH_STYLE).strip()
    return template.format(data_rule=DATA_RULE, style=style, **values)


def requirements_prompts(target_role: str, language: TextLanguage) -> tuple[str, str]:
    system = _system(REQUIREMENTS_PROMPT, language, max_requirements=MAX_REQUIREMENTS)
    return system, tagged_data({"target_role": target_role})


def section_prompts(section: AnalysisSection, language: TextLanguage, data: dict[str, Any]) -> tuple[str, str]:
    return _system(SECTION_PROMPT, language, section=SECTION_NAMES[section]), tagged_data(data)


def conclusion_prompts(language: TextLanguage, max_priorities: int, data: dict[str, Any]) -> tuple[str, str]:
    return _system(CONCLUSION_PROMPT, language, max_priorities=max_priorities), tagged_data(data)
