"""The sample CV the installer can add. Person, companies and figures are made up; it is written by
`write_cv`, which explains the format."""

from datetime import date

from aptum_api.common.enums import (
    EmploymentType,
    ExperienceArea,
    WorkAuthorization,
    WorkMode,
    WorkPreference,
)

SAMPLE_PROFILE_NAME = "Sample CV"

_LIMA = {"location_city": "Lima", "location_country_code": "PE"}

SAMPLE_CV = {
    "fields": {
        "first_name": "Alex",
        "last_name": "Rivera",
        "headline": "Senior Backend Engineer",
        "summary": (
            "Backend engineer with 8 years of experience building APIs and data platforms for banking and "
            "e-commerce. Focused on clean architecture, observability and mentoring.\n\n"
            "Comfortable owning a service end to end, from the data model and the API contract to "
            "deployment, monitoring and on-call."
        ),
        "phone": "+51 900 000 000",
        "contact_email": "alex.rivera@example.com",
        "based_in": "PE",
        "timezone_label": "PET",
        "preferred_template": "modern",
        "links": [
            {"kind": "linkedin", "label": "LinkedIn", "url": "https://linkedin.com/in/alex-rivera-demo", "visible": True},
            {"kind": "portfolio", "label": "Portfolio", "url": "https://alex-rivera.example.com", "visible": True},
        ],
        "work_authorization": WorkAuthorization.authorized,
        "work_authorization_country": "PE",
        "work_preferences": [WorkPreference.remote, WorkPreference.hybrid],
    },
    "experiences": [
        {
            "position": "Senior Backend Engineer",
            "employer": ("Example Consulting", "Information Technology and Services"),
            "client": ("Example Bank", "Banking"),
            "employment_type": EmploymentType.full_time,
            "work_mode": WorkMode.hybrid,
            "start_date": date(2022, 3, 1),
            "area": ExperienceArea.backend,
            "description": "Payments platform for a Peruvian retail bank.",
            "functions": [
                "Designed FastAPI services that handle 2 million transactions a day.",
                "Cut p95 latency by 40% with query tuning and caching.",
                "Mentored 4 engineers and led the design reviews of the team.",
            ],
            "skills": ["Python", "FastAPI", "PostgreSQL", "Docker"],
            **_LIMA,
        },
        {
            "position": "Backend Developer",
            "employer": ("Example Shop", "Retail"),
            "employment_type": EmploymentType.full_time,
            "work_mode": WorkMode.remote,
            "start_date": date(2018, 6, 1),
            "end_date": date(2022, 2, 1),
            "area": ExperienceArea.backend,
            "description": "Orders and delivery tracking for an online store.",
            "functions": [
                "Built the order tracking API used in 5 countries.",
                "Moved 12 services to AWS with Docker and automated deployments.",
                "Added Redis caching that halved the load of the database.",
            ],
            "skills": ["Python", "AWS", "Docker", "Redis"],
            **_LIMA,
        },
    ],
    "educations": [
        {
            "institution": "Example University",
            "degree": "Bachelor of Engineering",
            "field_of_study": "Systems Engineering",
            "start_year": 2013,
            "end_year": 2018,
            **_LIMA,
        },
    ],
    "skills": {
        "Backend": ["Python", "FastAPI", "PostgreSQL", "Redis"],
        "Cloud & DevOps": ["AWS", "Docker"],
    },
    "languages": [
        {"language_code": "es", "proficiency": "Native"},
        {"language_code": "en", "proficiency": "C1"},
    ],
    "certifications": [
        {
            "name": "Example Cloud Developer",
            "issuing_organization": "Example Institute",
            "issue_date": date(2023, 5, 1),
            "show_credential_url": False,
        },
    ],
    "projects": [
        {
            "name": "Payments Client",
            "description": "Open-source client for Peruvian digital wallets, with retries and webhooks.",
            "url": "https://example.com/payments-client",
            "start_date": date(2023, 6, 1),
        },
    ],
}
