import pytest

from aptum_api.common.figures import KnownFigures, unsupported_figures


def unsupported(source, draft, language="es", names=(), question=""):
    known = KnownFigures()
    known.add(source, question=question)
    return unsupported_figures(draft, known, language, names=names)


@pytest.mark.parametrize(
    ("source", "draft"),
    [
        ("1000 clientes", "1,000 clientes"),
        ("1000 clientes", "1.000 clientes"),
        ("1000 clientes", "1 000 clientes"),
        ("1000 clientes", "mil clientes"),
        ("1000 clientes", "1K clientes"),
        ("1'500,000 soles", "S/ 1.5 M"),
        ("S/ 1,500.50", "S/1500.50"),
        ("S/. 1.500,50", "1 500,50 soles"),
        ("5 mil soles", "S/ 5,000"),
        ("5000 dólares", "US$ 5k"),
        ("$5000", "US$ 5000"),
        ("USD5000", "$5,000"),
        ("30 por ciento", "**30%**"),
        ("30 %", "30 por ciento"),
        ("de 20 a 30%", "del 20% al 30%"),
        ("de 20% a 30%", "de 20 a 30 %"),
        ("entre 5 y 10 mil soles", "entre S/ 5,000 y S/ 10,000"),
        ("S/ 500 a 800", "de S/ 500 a S/ 800"),
        ("doce reportes", "12 reportes"),
        ("12 reportes", "doce reportes"),
        ("treinta y cinco tiendas", "35 tiendas"),
        ("dos mil quinientos cincuenta y dos", "2,552"),
        ("5 mil 500 clientes", "5500 clientes"),
        ("medio millón de soles", "S/ 500,000"),
        ("dos millones y medio", "2.5 millones"),
        ("tres docenas", "36 cajas"),
        ("un proyecto", "1 proyecto"),
        ("2021", "2021"),
        ("vendí 3.5 toneladas", "3,5 toneladas"),
        ("3 veces más", "3x"),
        ("3x", "3 veces"),
        ("5000 clientes", "miles de clientes"),
        ("miles de clientes", "miles de clientes"),
        ("Usé S3, OAuth 2.0 e ISO9001", "S3, OAuth2 e ISO 9001"),
        ("Usé ISO 9001 y Office 365", "ISO9001 y Office 365"),
        ("vendía a empresas", "ventas B2B"),
        ("Python 3.11.2", "Python 3.11.2"),
        ("ayudé", "Un equipo y una tienda, uno a uno"),
        ("2*3*4 cajas", "2, 3 y 4 cajas"),
    ],
)
def test_figures_that_the_source_gives(source, draft):
    assert unsupported(source, draft) == []


@pytest.mark.parametrize(
    ("source", "draft", "invented"),
    [
        ("vendía", "cincuenta clientes", ["cincuenta"]),
        ("vendía", "**5**0 clientes", ["50"]),
        ("vendía", "٥٠ clientes", ["50"]),
        ("vendía", "treinta y cinco por ciento", ["treinta y cinco por ciento"]),
        ("3.5", "5.3", ["5.3"]),
        ("3.5 horas", "35 horas", ["35"]),
        ("1000 soles", "1000 %", ["1000 %"]),
        ("30 clientes", "30% más clientes", ["30%"]),
        ("30%", "30 clientes", ["30"]),
        ("S/ 500", "US$ 500", ["US$ 500"]),
        ("€500", "$500", ["$500"]),
        ("5 mil", "5 millones", ["5 millones"]),
        ("5k", "5M", ["5M"]),
        ("S/ 5k", "S/ 5m", ["S/ 5m"]),
        ("10 clientes", "de 10 a 20 clientes", ["20"]),
        ("en 2021", "miles de clientes", ["miles"]),
        ("vendía", "cientos de clientes", ["cientos"]),
        ("vendía", "docenas de clientes", ["docenas"]),
        ("vendía", "atención 24/7", ["24", "7"]),
        ("usé S3", "3 proyectos", ["3"]),
        ("usé la nube", "usé S3", ["S3"]),
        ("inglés", "inglés C1", ["C1"]),
        ("vendía", "once clientes", ["once"]),
        ("vendía", "dos tiendas y dos tiendas", ["dos"]),
        ("vendía", "x3 ventas", ["3"]),
        ("vendía", "uno por ciento", ["uno por ciento"]),
        ("vendía", "PEN1500", ["1500"]),
        ("5 millones", "5 millones y dos premios", ["dos"]),
    ],
)
def test_invented_figures(source, draft, invented):
    found = unsupported(source, draft)
    assert len(found) == len(invented)
    assert all(expected in written for expected, written in zip(invented, found, strict=True))


@pytest.mark.parametrize(
    ("source", "draft", "invented"),
    [
        ("doce tiendas", "Led twelve stores", []),
        ("doce tiendas", "Once led a one-stop shop with one team", []),
        ("5 mil clientes", "Served five thousand customers", []),
        ("125 clientes", "one hundred and twenty-five customers", []),
        ("2.5 millones", "two million and a half", []),
        ("medio millón", "half a million", []),
        ("miles de clientes", "thousands of customers", []),
        ("vendía", "fifty customers", ["fifty"]),
        ("vendía", "twenty-five percent", ["twenty-five percent"]),
        ("vendía", "hundreds of customers", ["hundreds"]),
        ("vendía", "a thousand dollars", ["thousand dollars"]),
        ("vendía", "MS-DOS", []),
    ],
)
def test_english_drafts(source, draft, invented):
    assert unsupported(source, draft, "en") == invented


def test_a_name_of_the_form_with_digits_is_not_a_figure():
    assert unsupported("vendía", "Ventas en 3M y en Grupo 5", names=["3M", "Grupo 5", None]) == []
    assert unsupported("vendía", "Ventas de 20", names=["20"]) == ["20"]
    assert unsupported("vendía", "Ventas de S/ 3M", names=["3M"]) != []


def test_an_answer_takes_the_unit_of_its_question():
    question = "¿En qué porcentaje subieron los 40 pedidos?"
    assert unsupported("15", "15%", question=question) == []
    assert unsupported("5000", "S/ 5,000", question="¿Cuántos soles vendías?") == []
    assert unsupported("15", "S/ 15", question=question) == ["S/ 15"]
    assert unsupported("sí", "40 pedidos", question=question) == ["40"]
