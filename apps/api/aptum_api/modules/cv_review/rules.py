from collections.abc import Callable, Iterator
from dataclasses import dataclass
from datetime import date
from fractions import Fraction
from functools import cached_property
from hashlib import sha256
from itertools import pairwise

from aptum_api.common.enums import TextKind
from aptum_api.common.figures import has_figure
from aptum_api.common.utils import clean_line, normalize_name
from aptum_api.modules.cv_export.ats.document import format_month
from aptum_api.modules.cv_review.content import (
    CVContent,
    Job,
    PersonalProject,
    Study,
)
from aptum_api.modules.cv_review.schemas import (
    FindingCode,
    FindingField,
    FindingSeverity,
    FindingSource,
    ReviewCategory,
    ReviewFinding,
    ReviewSection,
)
from aptum_api.modules.cv_review.writing import (
    WrittenPassage,
    claims_too_many_years,
    useful_words,
    written_passages,
)
from aptum_api.modules.skills.categories import skill_key

ENOUGH_SUMMARY_WORDS = 12
ENOUGH_JOB_WORDS = 15
ENOUGH_PROJECT_WORDS = 10
ENOUGH_CV_WORDS = 30
ENOUGH_SKILLS = 5
FIGURE_SHARE = Fraction(1, 10)
STUDIES_SHARE = Fraction(17, 20)
ONE_STUDY_DETAIL = Fraction(1, 3)
SHARE_WITHOUT_JOB_DETAILS = Fraction(1, 2)
FIRST_POSSIBLE_YEAR = 1940
MIN_GAP_MONTHS = 6
RECENT_JOBS = 3
EXPIRES_SOON_MONTHS = 3
MAX_QUOTE_LENGTH = 300
MAX_LISTED_SKILLS = 5

ERROR, WARNING, SUGGESTION = FindingSeverity.error, FindingSeverity.warning, FindingSeverity.suggestion
EVIDENCE, PRESENTATION = ReviewCategory.evidence, ReviewCategory.presentation
BACKGROUND, CLARITY = ReviewCategory.background, ReviewCategory.clarity


def month_index(value: date) -> int:
    return value.year * 12 + value.month - 1


def share_of_enough(words: int, enough: int) -> Fraction:
    if words >= enough:
        return Fraction(1)
    return Fraction(1, 2) if words else Fraction(0)


def average(values: list[Fraction]) -> Fraction:
    return sum(values, Fraction(0)) / len(values) if values else Fraction(0)


def _study_detail(study: Study) -> Fraction:
    has_years = study.start_year is not None or study.end_year is not None
    return ONE_STUDY_DETAIL * (1 + bool(study.field_of_study) + has_years)


@dataclass(frozen=True)
class CVFacts:
    content: CVContent
    today: date

    @cached_property
    def written(self) -> list[WrittenPassage]:
        return written_passages(self.content, self.years_claim)

    @cached_property
    def years_claim(self) -> str | None:
        claim = claims_too_many_years(self.content, self.today)
        return claim.text if claim else None

    @cached_property
    def has_summary(self) -> bool:
        return any(item.passage.section == ReviewSection.summary for item in self.written)

    @cached_property
    def summary_words(self) -> int:
        return useful_words(self.written, ReviewSection.summary)

    @cached_property
    def words(self) -> int:
        return sum(item.useful_words for item in self.written)

    @cached_property
    def has_figure(self) -> bool:
        return any(
            item.is_useful and has_figure(item.passage.text)
            for item in self.written
            if item.passage.section != ReviewSection.summary
        )

    def job_words(self, job: Job) -> int:
        return useful_words(self.written, ReviewSection.experience, job.id)

    def project_words(self, project: PersonalProject) -> int:
        return useful_words(self.written, ReviewSection.projects, project.id)

    @cached_property
    def job_shares(self) -> dict[int, Fraction]:
        return {job.id: share_of_enough(self.job_words(job), ENOUGH_JOB_WORDS) for job in self.content.jobs}

    @cached_property
    def project_shares(self) -> dict[int, Fraction]:
        return {item.id: share_of_enough(self.project_words(item), ENOUGH_PROJECT_WORDS) for item in self.content.projects}

    @cached_property
    def study_shares(self) -> dict[int, Fraction]:
        return {study.id: _study_detail(study) for study in self.content.studies}

    @cached_property
    def evidence_share(self) -> Fraction:
        return self._evidence_with()

    def _evidence_with(
        self,
        *,
        jobs: dict[int, Fraction] | None = None,
        projects: dict[int, Fraction] | None = None,
        studies: dict[int, Fraction] | None = None,
        has_figure: bool | None = None,
    ) -> Fraction:
        figure = FIGURE_SHARE * (self.has_figure if has_figure is None else has_figure)

        def described(entries: dict[int, Fraction]) -> Fraction:
            return (1 - FIGURE_SHARE) * average(list(entries.values())) + figure if entries else Fraction(0)

        from_projects = described({**self.project_shares, **(projects or {})})
        from_studies = STUDIES_SHARE * average(list({**self.study_shares, **(studies or {})}.values()))
        others = max(from_projects, from_studies)
        if not self.content.jobs:
            return others
        return max(described({**self.job_shares, **(jobs or {})}), SHARE_WITHOUT_JOB_DETAILS * others)

    def _more_text_helps(self) -> bool:
        return self.words < ENOUGH_CV_WORDS

    def job_details_help(self, job: Job) -> bool:
        return self._more_text_helps() or self._evidence_with(jobs={job.id: Fraction(1)}) > self.evidence_share

    def project_details_help(self, project: PersonalProject) -> bool:
        return self._more_text_helps() or self._evidence_with(projects={project.id: Fraction(1)}) > self.evidence_share

    def study_detail_helps(self, study: Study) -> bool:
        better = self.study_shares[study.id] + ONE_STUDY_DETAIL
        return self._evidence_with(studies={study.id: better}) > self.evidence_share

    @cached_property
    def figure_helps(self) -> bool:
        return self._evidence_with(has_figure=True) > self.evidence_share

    def is_possible(self, start: date) -> bool:
        return start.year >= FIRST_POSSIBLE_YEAR and month_index(start) <= month_index(self.today)

    def is_future(self, value: date | None) -> bool:
        return value is not None and month_index(value) > month_index(self.today)

    def is_possible_year(self, year: int | None) -> bool:
        return year is None or FIRST_POSSIBLE_YEAR <= year <= self.today.year


def _finding(
    code: FindingCode,
    severity: FindingSeverity,
    category: ReviewCategory,
    section: ReviewSection,
    field: FindingField | None,
    title: str,
    detail: str,
    *,
    entry_id: int | None = None,
    text_kind: TextKind | None = None,
    quote: str | None = None,
    affects: bool = True,
) -> ReviewFinding:
    parts = [code.value, *([str(entry_id)] if entry_id is not None else [])]
    if quote:
        parts.append(sha256(quote.encode()).hexdigest()[:8])
    return ReviewFinding(
        id="-".join(parts),
        source=FindingSource.rules,
        code=code,
        severity=severity,
        category=category,
        section=section,
        entry_id=entry_id,
        field=field,
        text_kind=text_kind,
        title=title,
        detail=detail,
        quote=clean_line(quote, MAX_QUOTE_LENGTH),
        affects_score=affects,
    )


def _header(facts: CVFacts) -> Iterator[ReviewFinding]:
    content, header = facts.content, ReviewSection.header
    if not (content.first_name and content.last_name):
        yield _finding(
            FindingCode.missing_name, ERROR, PRESENTATION, header, FindingField.name,
            "Your full name is missing", "Add your first and last name.",
        )  # fmt: skip
    if not (content.email or content.phone):
        yield _finding(
            FindingCode.missing_contact, ERROR, PRESENTATION, header, FindingField.contact,
            "There is no way to contact you", "Add an email or a phone number.",
        )  # fmt: skip
    if not content.headline:
        yield _finding(
            FindingCode.missing_headline, WARNING, PRESENTATION, header, FindingField.headline,
            "The headline is missing", "Add a short line that says what you do, such as your job title.",
        )  # fmt: skip
    if not content.has_location:
        yield _finding(
            FindingCode.missing_location, SUGGESTION, PRESENTATION, header, FindingField.location,
            "Your location is missing", "Add the country where you live. A full address is not needed.",
        )  # fmt: skip
    if content.links and not content.visible_links:
        yield _finding(
            FindingCode.hidden_links, SUGGESTION, PRESENTATION, header, FindingField.links,
            "Your links are hidden", "Make at least one link visible, so people can open it.",
        )  # fmt: skip
    elif not content.links:
        yield _finding(
            FindingCode.missing_link, SUGGESTION, PRESENTATION, header, FindingField.links,
            "There is no link", "Add your LinkedIn profile, or another page that shows your work.",
        )  # fmt: skip


def _summary(facts: CVFacts) -> Iterator[ReviewFinding]:
    place = PRESENTATION, ReviewSection.summary, FindingField.summary
    if not facts.has_summary:
        yield _finding(
            FindingCode.missing_summary, WARNING, *place,
            "The summary is missing", "Write two or three sentences about what you do and what you are good at.",
            text_kind=TextKind.summary,
        )  # fmt: skip
    elif facts.summary_words < ENOUGH_SUMMARY_WORDS:
        yield _finding(
            FindingCode.short_summary, SUGGESTION, *place,
            "The summary is very short", "Say in two or three sentences what you do, where and what you are good at.",
            text_kind=TextKind.summary,
        )  # fmt: skip
    if facts.years_claim:
        yield _finding(
            FindingCode.overstated_years, WARNING, CLARITY, ReviewSection.summary, FindingField.summary,
            "The years of experience do not match",
            "The dates of your jobs add up to less. Correct the number, or add the jobs that are missing.",
            text_kind=TextKind.summary, quote=facts.years_claim, affects=facts.words > 0,
        )  # fmt: skip


def _evidence(facts: CVFacts) -> Iterator[ReviewFinding]:
    content = facts.content
    if not content.jobs:
        has_projects = bool(content.projects)
        yield _finding(
            FindingCode.missing_experience, SUGGESTION if has_projects else WARNING, EVIDENCE,
            ReviewSection.experience, None, "There is no experience",
            "If you have had a job, an internship or volunteer work, add it and say what you did there. If not, describe a "
            "project of your own or of your studies.",
            affects=not facts.evidence_share,
        )  # fmt: skip
    for job in content.jobs:
        place = EVIDENCE, ReviewSection.experience, FindingField.functions
        words = facts.job_words(job)
        written = job.description or job.bullets
        if not written:
            yield _finding(
                FindingCode.experience_without_details, WARNING, *place,
                "This job has no details", "Write what you did in this job, one task or achievement in each line.",
                entry_id=job.id, text_kind=TextKind.responsibilities, affects=facts.job_details_help(job),
            )  # fmt: skip
        elif words < ENOUGH_JOB_WORDS:
            yield _finding(
                FindingCode.experience_with_few_details, SUGGESTION, *place,
                "This job has few details", "Add your main tasks and what you achieved with them.",
                entry_id=job.id, text_kind=TextKind.responsibilities, affects=facts.job_details_help(job),
            )  # fmt: skip
    for project in content.projects:
        place = EVIDENCE, ReviewSection.projects, FindingField.description
        if not project.description:
            yield _finding(
                FindingCode.project_without_description, WARNING, *place,
                "This project has no description", "Say what the project is and what you did in it.",
                entry_id=project.id, text_kind=TextKind.project_description, affects=facts.project_details_help(project),
            )  # fmt: skip
        elif facts.project_words(project) < ENOUGH_PROJECT_WORDS:
            yield _finding(
                FindingCode.project_with_short_description, SUGGESTION, *place,
                "This project has a short description", "Add what you did in it and what came out of it.",
                entry_id=project.id, text_kind=TextKind.project_description, affects=facts.project_details_help(project),
            )  # fmt: skip
    section = ReviewSection.experience if content.jobs else ReviewSection.projects
    has_text = any(item.is_useful for item in facts.written if item.passage.section == section)
    if has_text and not facts.has_figure:
        yield _finding(
            FindingCode.no_figures, SUGGESTION, EVIDENCE, section,
            FindingField.functions if content.jobs else FindingField.description,
            "There is no number that shows your work",
            "Add one that you know is true, such as customers served, people in your team or products handled.",
            affects=facts.figure_helps,
        )  # fmt: skip


def _wording(facts: CVFacts) -> Iterator[ReviewFinding]:
    problems = {
        FindingCode.filler_only: (
            WARNING, "This text says very little", "Say what you did and with what.",
        ),
        FindingCode.filler_phrase: (
            SUGGESTION, "This text uses an empty phrase",
            "Start with what you did, such as \"served\" or \"organized\", instead of \"{}\".",
        ),
        FindingCode.repeated_bullet: (
            WARNING, "This line repeats another one", "Say what was different here, or keep only one of them.",
        ),
    }  # fmt: skip
    for item in facts.written:
        if item.problem is None:
            continue
        severity, title, detail = problems[item.problem]
        passage = item.passage
        yield _finding(
            item.problem, severity, CLARITY, passage.section, passage.field, title, detail.format(item.phrase),
            entry_id=passage.entry_id, text_kind=passage.text_kind, quote=passage.text, affects=facts.words > 0,
        )  # fmt: skip
    if facts.words < ENOUGH_CV_WORDS:
        yield _finding(
            FindingCode.little_text, SUGGESTION, CLARITY, ReviewSection.summary, None,
            "There is little text in your CV", "Tell more about what you have done, in a job, a project or your studies.",
        )  # fmt: skip


def _dates(facts: CVFacts) -> Iterator[ReviewFinding]:
    affects = facts.words > 0
    starts = [
        *((ReviewSection.experience, job.id, job.start_date) for job in facts.content.jobs),
        *((ReviewSection.projects, project.id, project.start_date) for project in facts.content.projects),
    ]
    for section, entry_id, start in starts:
        if start and not facts.is_possible(start):
            yield _finding(
                FindingCode.impossible_start_date, ERROR, CLARITY, section, FindingField.start_date,
                "The start date is not possible", f"It starts in {format_month(start)}. Correct the date.",
                entry_id=entry_id, affects=affects,
            )  # fmt: skip
    for job in facts.content.jobs:
        if facts.is_possible(job.start_date) and facts.is_future(job.end_date):
            yield _finding(
                FindingCode.future_end_date, WARNING, CLARITY, ReviewSection.experience, FindingField.end_date,
                "This job ends in the future",
                f"It ends in {format_month(job.end_date)}. If you still work there, leave the end date empty.",
                entry_id=job.id, affects=affects,
            )  # fmt: skip
    for study in facts.content.studies:
        if not facts.is_possible_year(study.start_year):
            yield _finding(
                FindingCode.impossible_start_date, ERROR, CLARITY, ReviewSection.education, FindingField.years,
                "The start year is not possible", f"It starts in {study.start_year}. Correct the year.",
                entry_id=study.id, affects=affects,
            )  # fmt: skip
    for certificate in facts.content.certificates:
        if certificate.issue_date and not facts.is_possible(certificate.issue_date):
            yield _finding(
                FindingCode.impossible_issue_date, ERROR, CLARITY, ReviewSection.certifications,
                FindingField.issue_date, "The issue date is not possible",
                f"It was issued in {format_month(certificate.issue_date)}. Correct the date.",
                entry_id=certificate.id, affects=affects,
            )  # fmt: skip


def _education(facts: CVFacts) -> Iterator[ReviewFinding]:
    content, section = facts.content, ReviewSection.education
    if not content.studies:
        yield _finding(
            FindingCode.missing_education, SUGGESTION if content.certificates else WARNING, BACKGROUND, section, None,
            "There is no education", "Add your studies, also if they are technical, at school or not finished.",
            affects=not content.certificates,
        )  # fmt: skip
    for study in content.studies:
        is_evidence = facts.study_detail_helps(study)
        category = EVIDENCE if is_evidence else BACKGROUND
        if not study.field_of_study:
            yield _finding(
                FindingCode.education_without_field, SUGGESTION, category, section, FindingField.field_of_study,
                "The field of study is missing", "Add what you studied, if these studies had a speciality.",
                entry_id=study.id, affects=is_evidence,
            )  # fmt: skip
        if study.start_year is None and study.end_year is None:
            yield _finding(
                FindingCode.education_without_years, SUGGESTION, category, section, FindingField.years,
                "The years are missing", "Add the year when you finished, or the one when you started.",
                entry_id=study.id, affects=is_evidence,
            )  # fmt: skip
    seen: set[tuple[str, str, str]] = set()
    for study in content.studies:
        key = (normalize_name(study.institution), normalize_name(study.degree), normalize_name(study.field_of_study or ""))
        if key in seen:
            yield _finding(
                FindingCode.duplicate_education, WARNING, BACKGROUND, section, None,
                "These studies are repeated", "Keep only one of the two entries.",
                entry_id=study.id, affects=False,
            )  # fmt: skip
        seen.add(key)


def _skills_and_languages(facts: CVFacts) -> Iterator[ReviewFinding]:
    content = facts.content
    place = BACKGROUND, ReviewSection.skills, FindingField.skills
    if not content.skills:
        yield _finding(
            FindingCode.missing_skills, WARNING, *place,
            "There are no skills", f"Add at least {ENOUGH_SKILLS} skills or tools that you really use.",
        )  # fmt: skip
    elif len(content.skills) < ENOUGH_SKILLS:
        yield _finding(
            FindingCode.few_skills, SUGGESTION, *place,
            "There are few skills", f"Add others that you really have, up to {ENOUGH_SKILLS} or more.",
        )  # fmt: skip
    listed = {skill_key(name) for name in content.skills}
    used = {skill_key(name): name for job in content.jobs for name in job.skills}
    unlisted = [name for key, name in used.items() if key not in listed]
    if unlisted:
        names = ", ".join(unlisted[:MAX_LISTED_SKILLS])
        yield _finding(
            FindingCode.skills_not_listed, SUGGESTION, *place,
            "Some skills are only in your jobs", f"Add them to your list of skills: {names}.", affects=False,
        )  # fmt: skip
    place = BACKGROUND, ReviewSection.languages, FindingField.languages
    if not content.languages:
        yield _finding(
            FindingCode.missing_languages, SUGGESTION, *place,
            "There are no languages", "Add the languages you speak, starting with your native one.",
        )  # fmt: skip
    elif all(language.level != "Native" for language in content.languages):
        yield _finding(
            FindingCode.missing_native_language, SUGGESTION, *place,
            "No language is marked as native", "Add your native language, or mark it as native.", affects=False,
        )  # fmt: skip


def _job_details(facts: CVFacts) -> Iterator[ReviewFinding]:
    jobs = facts.content.jobs[:RECENT_JOBS]
    missing = (
        (
            FindingCode.missing_work_mode, FindingField.work_mode,
            "Some jobs do not say the work mode", "Say if each job was on site, remote or hybrid.",
            [job.id for job in jobs if not job.has_work_mode],
        ),
        (
            FindingCode.missing_work_location, FindingField.location,
            "Some jobs do not say where they were", "Add the city or the country of each job.",
            [job.id for job in jobs if not job.has_location and not job.is_remote],
        ),
        (
            FindingCode.experience_without_skills, FindingField.skills,
            "Some jobs have no skills", "Add the skills or tools that you used in each job.",
            [job.id for job in jobs if not job.skills] if facts.content.skills else [],
        ),
    )  # fmt: skip
    for code, field, title, detail, ids in missing:
        if ids:
            yield _finding(
                code, SUGGESTION, EVIDENCE, ReviewSection.experience, field, title, detail,
                entry_id=ids[0] if len(ids) == 1 else None, affects=False,
            )  # fmt: skip


def _timeline(facts: CVFacts) -> Iterator[ReviewFinding]:
    now = month_index(facts.today)
    spans = sorted(
        (
            (month_index(job.start_date), min(month_index(job.end_date or facts.today), now), job)
            for job in facts.content.jobs
            if facts.is_possible(job.start_date)
        ),
        key=lambda span: (span[0], span[1], span[2].id),
    )
    place = EVIDENCE, ReviewSection.experience, FindingField.start_date
    latest = spans[0] if spans else None
    for previous, current in pairwise(spans):
        latest = max(latest, previous, key=lambda span: span[1])
        shared, gap = latest[1] - current[0], current[0] - latest[1] - 1
        if shared > 0:
            yield _finding(
                FindingCode.experience_overlap, SUGGESTION, *place,
                "Two jobs share some months",
                f"It overlaps with {latest[2].position}. Check the dates; if you had both jobs, leave it as it is.",
                entry_id=current[2].id, affects=False,
            )  # fmt: skip
        elif gap >= MIN_GAP_MONTHS:
            yield _finding(
                FindingCode.experience_gap, SUGGESTION, *place,
                "You may have something else to add",
                "If you had another job, a course or a project before this one, you can add it.",
                entry_id=current[2].id, affects=False,
            )  # fmt: skip


def _other_dates(facts: CVFacts) -> Iterator[ReviewFinding]:
    now = month_index(facts.today)
    for certificate in facts.content.certificates:
        place = BACKGROUND, ReviewSection.certifications
        if certificate.issue_date is None:
            yield _finding(
                FindingCode.certification_without_date, SUGGESTION, *place, FindingField.issue_date,
                "The date of this certification is missing", "Add the month when you got it.",
                entry_id=certificate.id, affects=False,
            )  # fmt: skip
        if certificate.expiration_date is None:
            continue
        remaining = month_index(certificate.expiration_date) - now
        when = format_month(certificate.expiration_date)
        if remaining < 0:
            yield _finding(
                FindingCode.expired_certification, WARNING, *place, FindingField.expiration_date,
                "This certification has expired", f"It expired in {when}. Renew it if you still need it.",
                entry_id=certificate.id, affects=False,
            )  # fmt: skip
        elif remaining <= EXPIRES_SOON_MONTHS:
            yield _finding(
                FindingCode.certification_expires_soon, SUGGESTION, *place, FindingField.expiration_date,
                "This certification expires soon", f"It expires in {when}. Renew it if you still need it.",
                entry_id=certificate.id, affects=False,
            )  # fmt: skip
    for project in facts.content.projects:
        if project.end_date and not project.start_date:
            yield _finding(
                FindingCode.project_without_start_date, SUGGESTION, CLARITY, ReviewSection.projects,
                FindingField.start_date, "The start date of this project is missing",
                "Add it, because the project only has an end date.", entry_id=project.id, affects=False,
            )  # fmt: skip


RULES: tuple[Callable[[CVFacts], Iterator[ReviewFinding]], ...] = (
    _header,
    _summary,
    _evidence,
    _dates,
    _wording,
    _education,
    _skills_and_languages,
    _job_details,
    _timeline,
    _other_dates,
)
SEVERITY_ORDER = list(FindingSeverity)


def find_problems(facts: CVFacts) -> list[ReviewFinding]:
    if facts.content.is_empty:
        return []
    findings: list[ReviewFinding] = []
    repeated: dict[str, int] = {}
    for rule in RULES:
        for finding in rule(facts):
            repeated[finding.id] = repeated.get(finding.id, 0) + 1
            count = repeated[finding.id]
            findings.append(finding if count == 1 else finding.model_copy(update={"id": f"{finding.id}-{count}"}))
    return sorted(findings, key=lambda finding: (SEVERITY_ORDER.index(finding.severity), not finding.affects_score))
