from datetime import date

from support.factories import cv_language, cv_skill, experience

from aptum_api.modules.commons.models import Degree
from aptum_api.modules.cv_review.content import CVContent, content_of
from aptum_api.modules.cvs.models import CV, Certification, Education, Project

TODAY = date(2026, 12, 15)
LINKEDIN = {"kind": "linkedin", "label": None, "url": "https://www.linkedin.com/in/ejemplo", "visible": True}


def study(entry_id, degree="Bachiller", institution="Universidad Ejemplo", field=None, start=None, end=None):
    return Education(
        id=entry_id,
        institution=institution,
        degree=Degree(name=degree, level="Undergraduate", rank=1),
        field_of_study=field,
        start_year=start,
        end_year=end,
        is_active=True,
    )


def project(entry_id, name, description=None, start=None, end=None):
    return Project(
        id=entry_id, name=name, description=description, start_date=start, end_date=end, show_url=True, is_active=True
    )


def certificate(entry_id, name, issued=None, expires=None):
    return Certification(
        id=entry_id, name=name, issuing_organization="Instituto Ejemplo", issue_date=issued, expiration_date=expires,
        show_credential_url=True, is_active=True,
    )  # fmt: skip


def job(entry_id, position, start, end, bullets, **fields):
    row = experience(position, fields.pop("company", "Tienda Ejemplo"), start, end, bullets, **fields)
    row.id = entry_id
    return row


def cv(**fields) -> CV:
    rows = {
        name: fields.pop(name, [])
        for name in ("experiences", "educations", "projects", "certifications", "skills", "languages")
    }
    result = CV(user_id=1, name="Main", is_default=True, links=fields.pop("links", []), **fields)
    for name, value in rows.items():
        setattr(result, name, value)
    return result


def empty() -> CV:
    return cv(first_name="Ana", last_name="Ejemplo")


def almost_empty() -> CV:
    return cv(
        first_name="Ana",
        last_name="Ejemplo",
        contact_email="ana@example.com",
        experiences=[job(1, "Vendedora", date(2025, 1, 1), None, [])],
    )


def student() -> CV:
    return cv(
        first_name="Luz",
        last_name="Ejemplo",
        headline="Estudiante de Contabilidad",
        target_role="Asistente contable",
        summary=(
            "Estudiante del último ciclo de Contabilidad. Conozco los registros de compras y ventas y uso Excel para "
            "ordenar la información de cada curso."
        ),
        contact_email="luz@example.com",
        based_in="PE",
        links=[LINKEDIN],
        educations=[study(1, field="Contabilidad", start=2022, end=2026)],
        projects=[
            project(
                1,
                "Registro de una bodega",
                "Organicé con dos compañeros el registro de ventas de una bodega familiar y preparé un resumen de cada "
                "mes en Excel.",
                date(2026, 3, 1),
            )
        ],
        skills=[cv_skill(name) for name in ("Excel", "Word", "Registro de compras", "Facturación")],
        languages=[cv_language("es", "Spanish", "Native")],
    )


def saleswoman() -> CV:
    return cv(
        first_name="Rosa",
        last_name="Ejemplo",
        headline="Vendedora de ropa",
        target_role="Supervisora de tienda",
        summary="Vendedora de ropa con trato directo al cliente. Manejo la caja, ordeno el almacén y apoyo en los inventarios.",
        phone="+51 900 000 000",
        based_in="PE",
        experiences=[
            job(
                1,
                "Vendedora",
                date(2023, 2, 1),
                None,
                [
                    "Atiendo a 40 clientes al día y los ayudo a elegir tallas.",
                    "Cuadro la caja al cierre del turno.",
                    "Responsable de los inventarios del almacén.",
                ],
                skills=["Atención al cliente"],
                location_city="Lima",
                work_mode="onsite",
            )
        ],
        educations=[study(1, degree="Secundaria completa", institution="Colegio Ejemplo")],
        skills=[cv_skill(name) for name in ("Atención al cliente", "Caja", "Inventarios")],
        languages=[cv_language("es", "Spanish", "Native")],
    )


def technician() -> CV:
    details = [
        ["Instalo y reviso tableros eléctricos en 12 edificios de oficinas.", "Coordino los turnos de 3 ayudantes y los pedidos de material."],
        ["Reparé motores y bombas de agua en una planta de alimentos, con turnos de noche.", "Llevé el registro de las fallas de cada equipo."],
        ["Cambié el cableado de 30 departamentos y probé cada circuito antes de la entrega a los dueños."],
        ["Mantenimiento de equipos."],
        ["Apoyé en obras."],
        [],
    ]  # fmt: skip
    years = [(2022, None), (2019, 2021), (2016, 2018), (2013, 2015), (2010, 2012), (2008, 2009)]
    return cv(
        first_name="Hugo",
        last_name="Ejemplo",
        headline="Técnico electricista",
        target_role="Jefe de mantenimiento",
        summary="Técnico electricista con 18 años de experiencia en edificios, plantas y viviendas. Dirijo equipos pequeños.",
        contact_email="hugo@example.com",
        phone="+51 900 000 001",
        based_in="PE",
        experiences=[
            job(index, "Electricista", date(start, 1, 1), date(end, 12, 1) if end else None, bullets, company=f"Empresa {index}")
            for index, ((start, end), bullets) in enumerate(zip(years, details, strict=True), 1)
        ],
        educations=[study(1, degree="Técnico", institution="Instituto Ejemplo", field="Electricidad", start=2005, end=2007)],
        certifications=[certificate(1, "Seguridad eléctrica", date(2020, 5, 1), date(2024, 5, 1))],
        skills=[cv_skill(name) for name in ("Tableros", "Motores", "Cableado", "Bombas", "Planos", "Seguridad")],
        languages=[cv_language("es", "Spanish", "Native")],
    )


def complete() -> CV:
    return cv(
        first_name="Alex",
        last_name="Example",
        headline="Data Analyst",
        target_role="Senior Data Analyst",
        summary="Data analyst with 6 years of experience in retail. I build reports that store managers use every week to plan orders.",
        contact_email="alex@example.com",
        phone="+51 900 000 002",
        based_in="PE",
        links=[LINKEDIN],
        experiences=[
            job(
                1, "Data Analyst", date(2023, 1, 1), None,
                [
                    "Built 14 Power BI reports that 60 store managers open every week.",
                    "Cut the monthly closing from five days to two with SQL checks.",
                ],
                skills=["SQL", "Power BI"], location_city="Lima", work_mode="hybrid", company="Retail Example",
            ),
            job(
                2, "Reporting Assistant", date(2020, 6, 1), date(2022, 12, 1),
                [
                    "Prepared the daily sales file of 35 stores in Excel and explained the differences to each manager.",
                    "Trained four new assistants on the reporting calendar.",
                ],
                skills=["Excel"], location_city="Lima", work_mode="onsite", company="Shop Example",
            ),
        ],
        educations=[study(1, field="Statistics", start=2015, end=2019)],
        projects=[project(1, "Price board", "Public board that compares the price of basic food in ten markets.", date(2024, 1, 1))],
        certifications=[certificate(1, "Data analysis", date(2024, 5, 1))],
        skills=[cv_skill(name) for name in ("SQL", "Power BI", "Excel", "Python", "Statistics")],
        languages=[cv_language("es", "Spanish", "Native"), cv_language("en", "English", "C1")],
    )  # fmt: skip


PROFILES = {
    "empty": empty,
    "almost_empty": almost_empty,
    "student": student,
    "saleswoman": saleswoman,
    "technician": technician,
    "complete": complete,
}


def content(name: str) -> CVContent:
    return content_of(PROFILES[name]())
