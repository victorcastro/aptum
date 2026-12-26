import io
import struct
import zipfile
import zlib

import pytest
from docx import Document
from docx.opc.constants import RELATIONSHIP_TYPE
from docx.oxml import parse_xml
from pypdf import PdfReader, PdfWriter
from pypdf.generic import DecodedStreamObject, NameObject
from reportlab.pdfgen import canvas

from aptum_api.core.exceptions import AptumError
from aptum_api.modules.cv_import import reader
from aptum_api.modules.cv_import.reader import read_cv_file

NAME = "María Peñaloza Ñúñez"
LINK = "https://www.example.com/in/maria-penaloza"


def make_pdf(pages=(NAME,), links=()) -> bytes:
    buffer = io.BytesIO()
    pdf = canvas.Canvas(buffer)
    for text in pages:
        pdf.drawString(50, 700, text)
        for link in links:
            pdf.linkURL(link, (50, 690, 200, 710))
        pdf.showPage()
    pdf.save()
    return buffer.getvalue()


def make_docx(document=None) -> bytes:
    if document is None:
        document = Document()
        document.add_paragraph(NAME)
    buffer = io.BytesIO()
    document.save(buffer)
    return buffer.getvalue()


def rewrite_pdf(content: bytes, change) -> bytes:
    writer = PdfWriter(clone_from=PdfReader(io.BytesIO(content)))
    change(writer)
    buffer = io.BytesIO()
    writer.write(buffer)
    return buffer.getvalue()


def add_entry(content: bytes, name: str, data: bytes, compression=zipfile.ZIP_DEFLATED) -> bytes:
    buffer = io.BytesIO(content)
    with zipfile.ZipFile(buffer, "a") as archive:
        archive.writestr(name, data, compression)
    return buffer.getvalue()


def assert_refused(filename: str, content: bytes, message: str) -> None:
    with pytest.raises(AptumError) as error:
        read_cv_file(filename, content)
    assert error.value.detail == message
    assert error.value.status_code == 400


def test_reads_pdf_with_accents_and_unique_web_links() -> None:
    content = make_pdf((NAME, "Lima, Perú"), links=(LINK, "mailto:maria@example.com"))

    assert read_cv_file("cv.PDF", content) == f"{NAME}\nLima, Perú\n{LINK}"


def test_reads_docx_in_document_order_without_repeating_merged_cells() -> None:
    document = Document()
    document.add_paragraph(NAME)
    table = document.add_table(rows=2, cols=2)
    table.cell(0, 0).merge(table.cell(0, 1)).text = "Experiencia"
    table.cell(1, 0).text = "Analista"
    table.cell(1, 1).text = "Arequipa"
    document.add_paragraph("Educación")

    assert read_cv_file("cv.docx", make_docx(document)) == f"{NAME}\nExperiencia\nAnalista\nArequipa\nEducación"


def test_reads_docx_header_footer_text_box_and_links() -> None:
    document = Document()
    paragraph = document.add_paragraph("Perfil")
    box = (
        '<w:r xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
        ' xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006">'
        "<mc:AlternateContent><mc:Choice><w:txbxContent><w:p><w:r><w:t>Cusco</w:t></w:r></w:p></w:txbxContent>"
        "</mc:Choice><mc:Fallback><w:txbxContent><w:p><w:r><w:t>Cusco</w:t></w:r></w:p></w:txbxContent>"
        "</mc:Fallback></mc:AlternateContent></w:r>"
    )
    paragraph._p.append(parse_xml(box))
    section = document.sections[0]
    section.header.paragraphs[0].text = NAME
    section.footer.paragraphs[0].text = "maria@example.com"
    for url in (LINK, LINK, "mailto:maria@example.com"):
        document.part.relate_to(url, RELATIONSHIP_TYPE.HYPERLINK, is_external=True)

    text = read_cv_file("cv.docx", make_docx(document))

    assert text == f"{NAME}\nPerfil\nCusco\n\nmaria@example.com\n{LINK}"


def test_normalises_control_characters_spaces_and_blank_lines() -> None:
    assert reader._normalise("Ñandú \x00\x07  \r\n\r\n \n\n\nPiura\t \n") == "Ñandú\n\nPiura"


@pytest.mark.parametrize(
    ("filename", "content"),
    [
        ("cv.pdf", b"plain text"),
        ("cv.docx", make_pdf()),
        ("cv.pdf", make_docx()),
        ("cv.doc", reader.OLE_SIGNATURE + b"old word"),
        ("cv.txt", make_pdf()),
    ],
)
def test_refuses_unsupported_types(filename: str, content: bytes) -> None:
    assert_refused(filename, content, reader.UNSUPPORTED_TYPE)


def test_refuses_zip_that_is_not_a_docx() -> None:
    content = add_entry(b"", "notes.txt", b"hola")

    assert_refused("cv.docx", content, reader.UNSUPPORTED_TYPE)


def test_refuses_empty_and_too_large_files() -> None:
    assert_refused("cv.pdf", b"", reader.EMPTY_FILE)
    assert_refused("cv.pdf", b"%PDF-" + b"0" * reader.MAX_FILE_BYTES, reader.FILE_TOO_LARGE)


def test_refuses_password_protected_files() -> None:
    locked = rewrite_pdf(make_pdf(), lambda writer: writer.encrypt("secret", algorithm="AES-256"))
    office = reader.OLE_SIGNATURE + reader.OLE_ENCRYPTED_STREAM

    assert_refused("cv.pdf", locked, reader.PASSWORD_PROTECTED)
    assert_refused("cv.docx", office, reader.PASSWORD_PROTECTED)


def test_reads_pdf_that_only_has_an_owner_password() -> None:
    content = rewrite_pdf(make_pdf(), lambda writer: writer.encrypt("", "owner", algorithm="AES-256"))

    assert read_cv_file("cv.pdf", content) == NAME


@pytest.mark.parametrize(
    ("filename", "content"),
    [
        ("cv.pdf", b"%PDF-1.7\ngarbage"),
        ("cv.docx", b"PK\x03\x04garbage"),
        ("cv.docx", add_entry(b"", "word/document.xml", b"<broken")),
        ("cv.docx", add_entry(make_docx(), "extra.bin", b"data", zipfile.ZIP_BZIP2)),
    ],
)
def test_refuses_damaged_files(filename: str, content: bytes) -> None:
    assert_refused(filename, content, reader.DAMAGED_FILE)


def test_limits_pdf_pages() -> None:
    assert read_cv_file("cv.pdf", make_pdf(("Lima",) * reader.MAX_PDF_PAGES))
    assert_refused("cv.pdf", make_pdf(("Lima",) * (reader.MAX_PDF_PAGES + 1)), reader.TOO_MANY_PAGES)


def test_limits_text_length() -> None:
    document = Document()
    document.add_paragraph("a" * (reader.MAX_TEXT_CHARS + 1))

    assert_refused("cv.docx", make_docx(document), reader.TOO_MUCH_TEXT)


@pytest.mark.parametrize(("filename", "content"), [("cv.pdf", make_pdf(("",))), ("cv.docx", make_docx(Document()))])
def test_refuses_files_without_text(filename: str, content: bytes) -> None:
    assert_refused(filename, content, reader.NO_TEXT)


def test_refuses_docx_that_expands_too_much() -> None:
    content = add_entry(make_docx(), "word/media/big.bin", bytes(reader.MAX_DOCX_UNCOMPRESSED_BYTES))

    assert_refused("cv.docx", content, reader.TOO_COMPLEX)


def test_refuses_docx_with_too_much_xml() -> None:
    content = add_entry(make_docx(), "word/extra.xml", bytes(reader.MAX_DOCX_XML_BYTES))

    assert_refused("cv.docx", content, reader.TOO_COMPLEX)


def test_refuses_docx_with_too_many_entries() -> None:
    buffer = io.BytesIO(make_docx())
    with zipfile.ZipFile(buffer, "a") as archive:
        for number in range(reader.MAX_DOCX_ENTRIES):
            archive.writestr(f"extra/{number}", b"")

    assert_refused("cv.docx", buffer.getvalue(), reader.TOO_COMPLEX)


def test_never_unpacks_more_than_the_declared_entry_size() -> None:
    real = b"a" * 200_000
    content = bytearray(add_entry(make_docx(), "word/media/lie.bin", real))
    header = content.rindex(b"PK\x01\x02")
    struct.pack_into("<I", content, header + 16, zlib.crc32(real[:10]))
    struct.pack_into("<I", content, header + 24, 10)

    unpacked = reader._unpack_safely(bytes(content))

    with zipfile.ZipFile(unpacked) as archive:
        assert archive.read("word/media/lie.bin") == real[:10]


def test_refuses_small_pdf_with_a_huge_stream() -> None:
    def inflate(writer: PdfWriter) -> None:
        stream = DecodedStreamObject()
        stream.set_data(b"BT (a) Tj ET\n" + b" " * (reader.MAX_PDF_STREAM_BYTES + 1))
        writer.pages[0][NameObject("/Contents")] = writer._add_object(stream.flate_encode())

    content = rewrite_pdf(make_pdf(), inflate)

    assert len(content) < 100_000
    assert_refused("cv.pdf", content, reader.TOO_COMPLEX)


def test_stops_reading_a_pdf_that_takes_too_long(monkeypatch) -> None:
    monkeypatch.setattr(reader, "MAX_READING_SECONDS", -1)

    assert_refused("cv.pdf", make_pdf("Rosa Quispe"), reader.TOO_COMPLEX)


def test_an_icon_between_two_values_becomes_a_space() -> None:
    assert reader._normalise("987654321\ue000rosa@example.com") == "987654321 rosa@example.com"
