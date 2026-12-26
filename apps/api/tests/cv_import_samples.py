from typing import Any

from aptum_api.ai.generation import InvalidGenerationError
from aptum_api.modules.cv_import.extraction import ExtractedCV

SOURCE = """ROSA QUISPE MAMANI
Analista de Datos
rosa.quispe@example.com | +51 999 888 777 | Lima, Perú
linkedin.com/in/rosa-quispe-demo

PERFIL
Analista con experiencia en retail. Trabajo con SQL * Python.

EXPERIENCIA
Analista de Datos - Comercial Andina S.A.C. (03/2021 - Actualidad)
• Automaticé 12 reportes de ventas.
Asistente de Sistemas - Textiles Misti (2018 - 2020)
• Atendí a 80 usuarios.

EDUCACIÓN
Bachiller en Ingeniería de Sistemas, Universidad Nacional del Misti, 2013 - 2017

HABILIDADES: SQL, Python, Power BI
IDIOMAS: Español nativo, Inglés intermedio
CERTIFICACIONES: Fundamentos de Datos, 05/2022
PROYECTOS: Tablero Abierto - tablero de precios
"""


def experience(**changes: Any) -> dict[str, Any]:
    return {
        "position": "Analista de Datos",
        "company": "Comercial Andina SAC",
        "city": "Lima",
        "country_code": "pe",
        "start_year": 2021,
        "start_month": 3,
        "end_year": None,
        "end_month": None,
        "is_current": True,
        "description": "",
        "functions": ["• Automaticé 12 reportes de ventas."],
        "skills": ["SQL", "sql"],
        **changes,
    }


OLD_JOB = experience(
    position="Asistente de Sistemas",
    company="Textiles Misti",
    start_year=2018,
    start_month=None,
    end_year=2020,
    is_current=False,
    functions=["Atendí a 80 usuarios."],
    skills=[],
)
EDUCATION = {
    "institution": "Universidad Nacional del Misti",
    "degree": None,
    "degree_as_written": "Bachiller",
    "field_of_study": "Ingeniería de Sistemas",
    "city": None,
    "country_code": "XX",
    "start_year": 2013,
    "end_year": 2017,
}
CERTIFICATION = {
    "name": "Fundamentos de Datos",
    "issuing_organization": None,
    "issue_year": 2022,
    "issue_month": 5,
    "credential_url": "not a url",
}


def extracted(**changes: Any) -> ExtractedCV:
    return ExtractedCV.model_validate(
        {
            "first_name": "Rosa",
            "last_name": "Quispe Mamani",
            "headline": "Analista de Datos",
            "summary": "Analista con experiencia en retail. Trabajo con SQL * Python.",
            "phone": "+51 999-888-777",
            "contact_email": "Rosa.Quispe@example.com",
            "country_code": "PE",
            "links": ["linkedin.com/in/rosa-quispe-demo"],
            "experiences": [experience(), OLD_JOB],
            "educations": [EDUCATION],
            "skill_groups": [{"name": None, "skills": ["SQL", "Python", "Power BI"]}],
            "languages": [
                {"language_code": "es", "proficiency": "native"},
                {"language_code": "en", "proficiency": "Intermediate"},
            ],
            "certifications": [CERTIFICATION],
            "projects": [{"name": "Tablero Abierto", "description": "tablero de precios", "url": None}],
            **changes,
        }
    )


ANSWERS = {
    "experience-2.start": "2018-02",
    "experience-2.end": "2020-11",
    "education-1.degree": "Bachelor's Degree",
    "language-en.proficiency": "B1",
    "certification-1.issuer": "Instituto Misti",
}


class FakeModel:
    def __init__(self, *results: ExtractedCV | Exception) -> None:
        self.results = list(results) or [extracted()]
        self.prompts: list[str] = []
        self.on_call = lambda: None

    def generate(self, *, system: str, prompt: str, schema: type) -> Any:
        self.prompts.append(prompt)
        self.on_call()
        result = self.results.pop(0)
        if isinstance(result, Exception):
            raise result
        assert schema is ExtractedCV
        return result


def invalid() -> InvalidGenerationError:
    return InvalidGenerationError("The AI model sent an answer that is not valid")
