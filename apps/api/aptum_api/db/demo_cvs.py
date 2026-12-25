"""Made-up CVs for the demo users, as plain data. `seed_demo.py` writes them to the database.

Companies are `(name, industry)` pairs, with the industry spelled as in the catalog; degrees,
languages and levels must exist in their catalogs. Skills are grouped by CV category, in print
order; the None group is `Other`.
"""

from datetime import date

from aptum_api.common.enums import (
    EmploymentType,
    ExperienceArea,
    WorkAuthorization,
    WorkMode,
    WorkPreference,
)

_LIMA = {"location_city": "Lima", "location_country_code": "PE"}
_CUSCO = {"location_city": "Cusco", "location_country_code": "PE"}

MODERATOR_CV = {
    "fields": {
        "summary": (
            "Data quality specialist with 9 years of experience keeping product, company and skill "
            "catalogs accurate for retail and job platforms. Focused on clear naming rules, "
            "deduplication and workflows that non-technical teams can follow.\n\n"
            "I have led catalog clean-ups of more than 200,000 records and trained the teams that "
            "keep them healthy."
        ),
        "phone": "+51 955 444 333",
        "contact_email": "mateo.rojas@example.com",
        "based_in": "PE",
        "timezone_label": "PET",
        "preferred_template": "basic",
        "links": [
            {"kind": "linkedin", "label": "LinkedIn", "url": "https://linkedin.com/in/mateo-rojas-demo", "visible": True},
        ],
        "work_authorization": WorkAuthorization.authorized,
        "work_authorization_country": "PE",
        "work_preferences": [WorkPreference.hybrid, WorkPreference.onsite],
    },
    "experiences": [
        {
            "position": "Data Quality Lead",
            "employer": ("Falabella", "Retail"),
            "employment_type": EmploymentType.full_time,
            "work_mode": WorkMode.hybrid,
            "start_date": date(2021, 4, 1),
            "area": ExperienceArea.other,
            "description": "Product catalog of a regional retailer.",
            "functions": [
                "Led 5 analysts who review 3,000 catalog changes a week.",
                "Reduced duplicate products by 62% with matching rules in SQL and Python.",
                "Wrote the naming guide used by 4 country teams.",
            ],
            "skills": ["SQL", "Python", "Power BI", "Data Governance"],
            **_LIMA,
        },
        {
            "position": "Catalog Analyst",
            "employer": ("Bumeran", "Human Resources"),
            "employment_type": EmploymentType.full_time,
            "work_mode": WorkMode.onsite,
            "start_date": date(2017, 2, 1),
            "end_date": date(2021, 3, 1),
            "area": ExperienceArea.other,
            "description": "Skills and companies catalog of a job board.",
            "functions": [
                "Merged 8,000 duplicate companies without losing their job offers.",
                "Built Power BI dashboards that track catalog errors by source.",
            ],
            "skills": ["SQL", "Power BI", "Microsoft Excel"],
            **_LIMA,
        },
    ],
    "educations": [
        {
            "institution": "Universidad de Lima",
            "degree": "Bachelor of Science",
            "field_of_study": "Industrial Engineering",
            "start_year": 2011,
            "end_year": 2016,
            **_LIMA,
        },
    ],
    "skills": {
        "Data": ["SQL", "Python", "Power BI", "Microsoft Excel"],
        "Practices": ["Data Governance", "Taxonomy Design"],
    },
    "languages": [
        {"language_code": "es", "proficiency": "Native"},
        {"language_code": "en", "proficiency": "B2"},
    ],
    "certifications": [
        {
            "name": "Microsoft Certified: Power BI Data Analyst Associate",
            "issuing_organization": "Microsoft",
            "issue_date": date(2023, 8, 1),
            "credential_id": "MS-PL300-2023-0201",
            "show_credential_url": False,
        },
    ],
    "projects": [
        {
            "name": "Catalog Health",
            "description": "Weekly report that scores a catalog by duplicates, typos and missing fields.",
            "url": "https://catalog-health.example.dev",
            "start_date": date(2022, 5, 1),
        },
    ],
}

CATALOG_EDITOR_CV = {
    "fields": {
        "summary": (
            "Taxonomy and content specialist with 6 years of experience organizing skills, industries "
            "and help content for digital products, in Spanish and English."
        ),
        "contact_email": "valeria.quispe@example.com",
        "based_in": "PE",
        "links": [
            {"kind": "portfolio", "label": "Portfolio", "url": "https://valeria-quispe.example.dev", "visible": True},
        ],
        "available_immediately": True,
        "work_preferences": [WorkPreference.remote],
    },
    "experiences": [
        {
            "position": "Taxonomy Consultant",
            "employer": ("Quispe Content Studio", "Media"),
            "employment_type": EmploymentType.freelance,
            "work_mode": WorkMode.remote,
            "start_date": date(2022, 1, 1),
            "area": ExperienceArea.other,
            "functions": [
                "Designed a taxonomy of 1,200 skills for an online learning platform.",
                "Reviews and renames catalog entries for 3 clients every month.",
            ],
            "skills": ["Taxonomy Design", "Airtable"],
            **_CUSCO,
        },
        {
            "position": "Content Editor",
            "employer": ("El Comercio", "Media"),
            "employment_type": EmploymentType.part_time,
            "work_mode": WorkMode.hybrid,
            "start_date": date(2019, 6, 1),
            "end_date": date(2022, 6, 1),
            "area": ExperienceArea.other,
            "functions": ["Tagged and edited 40 articles a week for the digital edition."],
            "skills": ["Copywriting", "WordPress"],
            **_LIMA,
        },
        {
            "position": "Community Manager",
            "employer": ("Hotel Andino Demo", "Hospitality"),
            "employment_type": EmploymentType.temporary,
            "start_date": date(2018, 12, 1),
            "end_date": date(2019, 3, 1),
            "is_active": False,
            "functions": ["Answered guest questions on social media."],
            "skills": ["Copywriting"],
            **_CUSCO,
        },
    ],
    "educations": [
        {
            "institution": "Universidad Nacional de San Antonio Abad del Cusco",
            "degree": "Bachelor of Arts",
            "field_of_study": "Communication",
            "start_year": 2014,
            "end_year": 2018,
            **_CUSCO,
        },
    ],
    "skills": {
        "Content": ["Taxonomy Design", "Copywriting"],
        None: ["Airtable", "WordPress"],
    },
    "languages": [
        {"language_code": "es", "proficiency": "Native"},
        {"language_code": "en", "proficiency": "C1"},
    ],
    "certifications": [],
    "projects": [],
}

CANDIDATE_CV = {
    "fields": {
        "summary": (
            "Data engineer with 5 years of experience building batch and streaming pipelines for "
            "banking and telecom. Focused on data that is tested, documented and on time."
        ),
        "phone": "+51 944 222 111",
        "contact_email": "diego.paredes@example.com",
        "based_in": "PE",
        "timezone_label": "PET",
        "preferred_template": "modern",
        "links": [
            {"kind": "linkedin", "label": "LinkedIn", "url": "https://linkedin.com/in/diego-paredes-demo", "visible": True},
            {"kind": "github", "label": "GitHub", "url": "https://github.com/diego-paredes-demo", "visible": True},
        ],
        "work_authorization": WorkAuthorization.requires_sponsorship,
        "work_authorization_country": "ES",
        "work_preferences": [WorkPreference.remote, WorkPreference.relocation],
    },
    "experiences": [
        {
            "position": "Data Engineer",
            "employer": ("NTT Data", "Information Technology and Services"),
            "client": ("Interbank", "Banking"),
            "employment_type": EmploymentType.full_time,
            "work_mode": WorkMode.remote,
            "start_date": date(2022, 7, 1),
            "area": ExperienceArea.backend,
            "description": "Customer data platform for a retail bank.",
            "functions": [
                "Built 30 Airflow pipelines that load 500 GB a day into the data lake.",
                "Added dbt tests that catch 90% of data errors before they reach reports.",
                "Moved fraud alerts from nightly batches to Kafka streams.",
            ],
            "skills": ["Python", "Apache Airflow", "dbt", "Kafka", "AWS"],
            **_LIMA,
        },
        {
            "position": "BI Developer",
            "employer": ("Entel Peru", "Telecommunications"),
            "employment_type": EmploymentType.full_time,
            "work_mode": WorkMode.onsite,
            "start_date": date(2020, 3, 1),
            "end_date": date(2022, 6, 1),
            "area": ExperienceArea.other,
            "functions": [
                "Modeled the sales data warehouse in PostgreSQL.",
                "Cut the monthly closing report from 6 hours to 40 minutes.",
            ],
            "skills": ["SQL", "PostgreSQL", "Power BI"],
            **_LIMA,
        },
    ],
    "educations": [
        {
            "institution": "Universidad Peruana de Ciencias Aplicadas",
            "degree": "Master of Science",
            "field_of_study": "Data Science",
            "start_year": 2025,
            **_LIMA,
        },
        {
            "institution": "Universidad Nacional Mayor de San Marcos",
            "degree": "Bachelor of Engineering",
            "field_of_study": "Software Engineering",
            "start_year": 2015,
            "end_year": 2019,
            **_LIMA,
        },
    ],
    "skills": {
        "Data": ["Apache Airflow", "dbt", "Kafka", "SQL", "PostgreSQL"],
        "Programming": ["Python"],
        None: ["AWS", "Power BI"],
    },
    "languages": [
        {"language_code": "es", "proficiency": "Native"},
        {"language_code": "en", "proficiency": "B2"},
    ],
    "certifications": [
        {
            "name": "AWS Certified Data Engineer - Associate",
            "issuing_organization": "Amazon Web Services",
            "issue_date": date(2024, 10, 1),
            "expiration_date": date(2027, 10, 1),
            "credential_id": "AWS-DEA-2024-0301",
            "credential_url": "https://www.credly.com/badges/aws-certified-data-engineer-associate",
        },
    ],
    "projects": [
        {
            "name": "Lima Transit Data",
            "description": "Open dataset and pipeline with the bus routes and schedules of Lima.",
            "url": "https://github.com/diego-paredes-demo/lima-transit-data",
            "start_date": date(2023, 9, 1),
        },
    ],
}

INACTIVE_CV = {
    "fields": {"based_in": "PE"},
    "experiences": [
        {
            "position": "QA Engineer",
            "employer": ("Belcorp", "Retail"),
            "employment_type": EmploymentType.contract,
            "work_mode": WorkMode.hybrid,
            "start_date": date(2021, 1, 1),
            "end_date": date(2023, 11, 1),
            "area": ExperienceArea.other,
            "functions": ["Automated 150 regression tests with Cypress."],
            "skills": ["Cypress", "Postman"],
            **_LIMA,
        },
    ],
    "educations": [
        {
            "institution": "Tecsup",
            "degree": "Technical Diploma",
            "field_of_study": "Software Development",
            "start_year": 2017,
            "end_year": 2020,
            **_LIMA,
        },
    ],
    "skills": {None: ["Cypress", "Postman"]},
    "languages": [{"language_code": "es", "proficiency": "Native"}],
    "certifications": [],
    "projects": [],
}

DEMO_CVS = {
    "moderator@aptum.test": MODERATOR_CV,
    "editor@aptum.test": CATALOG_EDITOR_CV,
    "candidate@aptum.test": CANDIDATE_CV,
    "inactive@aptum.test": INACTIVE_CV,
}

EXTRA_PROFILES = {
    "user@aptum.test": (
        {
            "name": "Full Stack",
            "headline": "Full Stack Engineer",
            "summary": (
                "Full stack engineer with 8 years of experience shipping payment and e-commerce products, "
                "from React screens to the APIs and data models behind them."
            ),
            "hidden": ("Software Developer Intern",),
        },
        {
            "name": "Tech Lead",
            "headline": "Backend Tech Lead",
            "summary": (
                "Backend engineer who leads by example: mentors engineers, runs design and code reviews, "
                "and turns ambiguous product problems into simple, reliable services for banking."
            ),
            "hidden": ("Software Developer Intern", "Full Stack Developer"),
        },
    ),
    "candidate@aptum.test": (
        {
            "name": "BI Analyst",
            "headline": "Business Intelligence Analyst",
            "summary": (
                "BI analyst with 5 years of experience in banking and telecom. Turns raw data into "
                "warehouses, dashboards and reports that business teams trust."
            ),
            "hidden": (),
        },
    ),
    "admin@aptum.test": (
        {
            "name": "Engineering Manager",
            "headline": "Engineering Manager",
            "summary": (
                "Engineering manager with a platform background and 12 years in fintech and e-commerce. "
                "I hire and grow teams, set the roadmap with product and finance, and keep delivery "
                "predictable without losing reliability."
            ),
            "hidden": ("Backend Developer",),
        },
    ),
}
