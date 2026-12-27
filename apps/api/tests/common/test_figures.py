
import pytest

from aptum_api.common.figures import KnownFigures, has_figure, unsupported_figures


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


@pytest.mark.parametrize(
    ("source", "draft"),
    [
        ("Reduje las mermas en 20%", "Atendí en 20 distritos"),
        ("Bajé de 30% a 10%", "Lideré un equipo de 30 personas"),
        ("Vendí más de 20 mil soles", "Atendí a más de 20 clientes"),
        ("Manejé una caja de 2.5 millones", "Equipo de 2 personas"),
        ("Manejé una caja de 2.5 millones", "Caja de 2 tiendas"),
        ("Vendí por S/ 20", "Vendí por 20 días"),
        ("Vendí 20 soles", "Vendí 20 autos"),
        ("Crecí en 3x", "Trabajé en 3 tiendas"),
        ("Usé v2.5", "Usé v2"),
        ("Usé v 2.5 millones", "Usé v2"),
        ("Bajé de 30% a 10%", "Usé de30"),
        ("Fueron 20 mil", "Fueron 20"),
        ("20 clientes y 30% más", "de 20 a 30%"),
        ("Abrí a las 8:00 a. m.", "Abrí 8 tiendas"),
        ("Atendía de 8:00 a 17:00", "Atendí a cientos de clientes"),
        ("Vendía S/ 5,000", "Atendí a miles de clientes"),
        ("Dupliqué las ventas", "Abrí 2 tiendas"),
        ("Atendía 2 veces por semana", "Dupliqué las ventas"),
        ("Atendía 2 veces por semana", "Vendí 2 veces más"),
        ("Trabajé medio año", "Lideré a 6 personas"),
        ("Obtuve un premio", "Obtuve el 1er puesto"),
        ("Obtuve un premio", "Obtuve el primer puesto"),
        ("Trabajé 2 años", "2 años y medio"),
    ],
)
def test_a_figure_with_another_meaning_is_not_a_source(source, draft):
    assert unsupported(source, draft)


@pytest.mark.parametrize("draft", ["Ventas de Zona 5 millones", "Zona 5%", "Zona 5.5", "Zona 5 mil"])
def test_the_name_of_the_form_does_not_hide_a_quantity(draft):
    assert unsupported("vendía", draft, names=["Zona 5"])


SPANISH_QUANTITIES = [
    ("un centenar de clientes", "100 clientes"),
    ("una decena de clientes", "10 clientes"),
    ("una docena de cajas", "12 cajas"),
    ("media docena de cajas", "6 cajas"),
    ("una veintena de cajas", "20 cajas"),
    ("un millar de cajas", "1000 cajas"),
    ("varios cientos", "500 clientes"),
    ("cientos, tal vez miles", "5000 clientes"),
    ("un cuarto menos", "25% menos"),
    ("un tercio del gasto", "33% del gasto"),
    ("la tercera parte del gasto", "33% del gasto"),
    ("un cuarto del gasto", "25% del gasto"),
    ("un cuarto de los gastos", "25% de los gastos"),
    ("la cuarta parte", "25%"),
    ("tres cuartos del gasto", "75%"),
    ("dos tercios del gasto", "67%"),
    ("Reduje las mermas a la mitad", "50% de mermas"),
    ("Dupliqué las ventas", "2x"),
    ("Logré duplicar las ventas", "2 veces más ventas"),
    ("Tripliqué las ventas", "3x"),
    ("Logré triplicar las ventas", "3x"),
    ("He duplicado las ventas", "2x"),
    ("Vendí el doble", "2x"),
    ("Vendí el triple", "3x"),
    ("Doblé las ventas", "2x"),
    ("un par de tiendas", "dos tiendas"),
    ("2 años y medio", "2.5 años"),
    ("un año y medio", "18 meses"),
    ("medio año", "6 meses"),
    ("media hora", "30 minutos"),
    ("8am", "8:00 a. m."),
    ("5pm", "17:00"),
    ("8 de la mañana", "8 a. m."),
    ("primer puesto", "1er puesto"),
    ("treintaicinco cajas", "35 cajas"),
    ("treinticinco cajas", "35 cajas"),
    ("20 porsiento", "20%"),
]


@pytest.mark.parametrize(("words", "digits"), SPANISH_QUANTITIES)
def test_spanish_quantities_need_a_source_and_match_their_equivalents(words, digits):
    assert unsupported("vendía", words)
    assert unsupported(digits, words) == []
    if "cientos" not in words:
        assert unsupported(words, digits) == []


@pytest.mark.parametrize(
    ("words", "equivalent"),
    [
        ("Doubled sales", "2x"),
        ("Helped to double sales", "2x"),
        ("Tripled sales", "3x"),
        ("Sold twice as much", "2x"),
        ("Trained new staff twice a week", "2 times a week"),
        ("A tenfold increase", "10x"),
        ("A ten-fold increase", "10x"),
        ("A 10-fold increase", "10x"),
        ("Cut costs in half", "50%"),
        ("Halved costs", "50%"),
        ("Trained half of the team", "50%"),
        ("Cut a third of the costs", "33%"),
        ("Cut costs by a quarter", "25%"),
        ("Sold a dozen cars", "12 cars"),
        ("Sold half a dozen cars", "6 cars"),
        ("Led a couple of people", "2 people"),
        ("Worked two and a half years", "2.5 years"),
        ("Worked a year and a half", "18 months"),
        ("Won first place", "1st place"),
    ],
)
def test_english_quantities_need_a_source_and_match_their_equivalents(words, equivalent):
    assert unsupported("vendía", words, "en")
    assert unsupported(equivalent, words, "en") == []
    assert unsupported(words, equivalent, "en") == []


@pytest.mark.parametrize(
    ("draft", "language"),
    [
        ("Fui el cuarto empleado y limpié el cuarto de baño y un cuarto de máquinas", "es"),
        ("Estudié un doble grado, hice doble turno y el doble turno", "es"),
        ("Doblé la ropa y doblé las prendas", "es"),
        ("Evité duplicar esfuerzos y quité registros duplicados", "es"),
        ("Dupliqué llaves", "es"),
        ("Trabajé media jornada, medio tiempo, con nivel medio, desde la media de ventas", "es"),
        ("Entré a mitad de año, en la mitad del proyecto", "es"),
        ("Primer empleo, segundo turno, mi primer contacto", "es"),
        ("Half-time job in the first half of the year, double-checked a double degree", "en"),
        ("Doubled as cashier for a third party and reported each quarter, many miles away", "en"),
    ],
)
def test_words_that_are_not_quantities(draft, language):
    assert unsupported("vendía", draft, language) == []


@pytest.mark.parametrize(
    ("source", "draft"),
    [
        ("Trabajaba de 8am a 5pm", "Atendí de 8:00 a. m. a 5:00 p. m."),
        ("Turno de 8 a 5", "Turno de 8:00 a 17:00"),
        ("Atención de lunes a sábado de 9 a 18", "Atención de lunes a sábado de 9:00 a 18:00"),
        ("Turno de 8:00 a 17:00", "Horario de 8 a 5."),
        ("Abría a las 8am", "Abrí a las 8 la tienda"),
        ("Trabajé 2 años y medio", "Más de 2 años de experiencia"),
        ("Cobraba 5 lucas", "Cobré 5 lucas"),
        ("Usé GPT-4o y EC2", "GPT4o y EC-2"),
        ("Usé GPT4o", "GPT-4o"),
        ("Quedé en el puesto 3", "Obtuve el 3er puesto"),
    ],
)
def test_the_same_figure_written_in_another_way(source, draft):
    assert unsupported(source, draft) == []


@pytest.mark.parametrize(
    ("source", "draft"),
    [
        ("Bajé los errores de 8 a 5", "Reduje de 8:00 a 17:00"),
        ("Turno de 8 a 11", "Turno de 8:00 a 23:00"),
        ("Cobraba 5 lucas", "Cobré S/ 5,000"),
        ("Cobraba 5 lucas", "Cobré S/ 5"),
        ("Trabajaba de 8am a 5pm", "Trabajé de 8:00 a. m. a 6:00 p. m."),
    ],
)
def test_ambiguous_figures_are_not_a_source(source, draft):
    assert unsupported(source, draft)


def test_only_a_clear_question_gives_its_unit_to_the_answer():
    assert unsupported("2000", "S/ 2,000", question="¿Cuánto dinero vendías al mes?") == []
    assert unsupported("de 2000 a 3000", "S/ 2,000 a S/ 3,000", question="¿Cuánto dinero vendías?") == []
    assert unsupported("2000", "S/ 2,000", question="¿Cuánto vendías al mes?")
    assert unsupported("2000", "S/ 2,000", question="¿Cuánto dinero y cuántos productos vendías?")
    assert unsupported("15 en 3 meses", "3%", question="¿En qué porcentaje subieron las ventas?")


@pytest.mark.parametrize(
    ("source", "spanish", "english"),
    [
        ("atendía a 100 y pico personas", "más de 100 personas", "more than 100 people"),
        ("atendía a cien y pico", "más de cien personas", "over a hundred people"),
        ("atendía a 80 y tantos", "más de 80 personas", "over 80 people"),
        ("atendía como 80 al día", "unos 80 clientes", "about 80 customers"),
        ("atendía como ochenta", "aproximadamente 80 clientes", "approximately 80 customers"),
        ("casi 80", "cerca de 80 clientes", "nearly 80 customers"),
        ("unas 3 o 4 personas", "de 3 a 4 personas", "three to four people"),
        ("veinte y pico personas", "más de 20 personas", "more than twenty people"),
        ("20 y pico mil soles", "más de 20 mil soles", "more than S/ 20,000"),
        ("como 5 mil y pico soles", "más de S/ 5,000", "more than S/ 5,000"),
        ("20 mil y pico", "más de 20 mil", "more than 20,000"),
    ],
)
def test_colloquial_approximations(source, spanish, english):
    assert unsupported(source, spanish) == []
    assert unsupported(source, english, "en") == []


def test_an_approximation_does_not_support_another_figure():
    assert unsupported("100 y pico", "más de 200 personas") == ["200"]
    assert unsupported("20 y pico mil soles", "más de 20 clientes") == ["20"]


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("Atendí a cuarenta clientes", True),
        ("Reduje el tiempo a la mitad", True),
        ("Obtuve el primer puesto en ventas", True),
        ("Vendí 3 autos", True),
        ("Ganancias de S/ 500", True),
        ("Atendí a una clienta", False),
        ("Trabajé desde 2021", False),
        ("Usé ISO 9001 en la planta", False),
        ("Ventas B2B", False),
    ],
)
def test_figures_in_digits_and_words(text, expected):
    assert has_figure(text) is expected
