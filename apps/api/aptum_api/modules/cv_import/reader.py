import io
import re
import unicodedata
import zipfile
from collections.abc import Iterable, Iterator
from pathlib import PurePath
from threading import BoundedSemaphore
from time import monotonic

from docx import Document
from docx.opc.constants import RELATIONSHIP_TYPE
from docx.oxml.ns import qn
from pypdf import PasswordType, PdfReader, apply_configuration
from pypdf.errors import LimitReachedError

from aptum_api.core.exceptions import AptumError

MAX_FILE_BYTES = 10 * 1024 * 1024
MAX_PDF_PAGES = 20
MAX_TEXT_CHARS = 60_000
MAX_DOCX_UNCOMPRESSED_BYTES = 50 * 1024 * 1024
MAX_DOCX_XML_BYTES = 10 * 1024 * 1024
MAX_DOCX_ENTRIES = 1_000
MAX_PDF_STREAM_BYTES = 5 * 1024 * 1024
ZIP_CHUNK_BYTES = 64 * 1024
MAX_READING_SECONDS = 10
MAX_PARALLEL_READS = 2

PDF_LIMITS = {
    "maximum_declared_stream_length": MAX_FILE_BYTES,
    "array_based_stream_maximum_output_length": MAX_PDF_STREAM_BYTES,
    "zlib_maximum_output_length": MAX_PDF_STREAM_BYTES,
    "lzw_maximum_output_length": MAX_PDF_STREAM_BYTES,
    "run_length_maximum_output_length": MAX_PDF_STREAM_BYTES,
    "brotli_maximum_output_length": MAX_PDF_STREAM_BYTES,
    "ascii85_maximum_output_length": MAX_FILE_BYTES,
    "jbig2_maximum_output_length": MAX_PDF_STREAM_BYTES,
    "stream_decoding_work_maximum_length": 4 * MAX_PDF_STREAM_BYTES,
    "stream_parsing_work_maximum_count": 300_000,
    "xform_maximum_invocations_per_extraction": 50,
    "page_tree_maximum_entries": 1_000,
    "page_tree_maximum_page_entries": 20_000,
}

PDF_SIGNATURE = b"%PDF-"
PDF_SIGNATURE_WINDOW = 1024
ZIP_SIGNATURE = b"PK\x03\x04"
OLE_SIGNATURE = b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"
OLE_ENCRYPTED_STREAM = "EncryptedPackage".encode("utf-16-le")
DOCX_MAIN_PART = "word/document.xml"
XML_EXTENSIONS = (".xml", ".rels")
SAFE_ZIP_COMPRESSIONS = (zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED)
WEB_LINK_PREFIXES = ("http://", "https://")
FALLBACK_TAG = "{http://schemas.openxmlformats.org/markup-compatibility/2006}Fallback"
SKIPPED_TAGS = (FALLBACK_TAG, qn("w:pPr"), qn("w:rPr"))
BREAK_TEXT = {qn("w:tab"): "\t", qn("w:br"): "\n", qn("w:cr"): "\n"}

EMPTY_FILE = "The file is empty."
FILE_TOO_LARGE = "The file is too large. The limit is 10 MB."
UNSUPPORTED_TYPE = "Only PDF and .docx files work. If you have a .doc file, save it as PDF or .docx."
PASSWORD_PROTECTED = "The file has a password. Remove the password and upload it again."
DAMAGED_FILE = "The file seems to be damaged. Save it again and upload it."
TOO_COMPLEX = "The file is too heavy to read. Save a simpler copy and upload it."
TOO_MANY_PAGES = f"The PDF has too many pages. The limit is {MAX_PDF_PAGES}."
TOO_MUCH_TEXT = "The file has too much text for a CV. Upload a shorter one."
NO_TEXT = "We found no text. The file seems to be an image, and Aptum cannot read images yet."


_reading = BoundedSemaphore(MAX_PARALLEL_READS)


def read_cv_file(filename: str, content: bytes) -> str:
    _check_size(content)
    read = _pick_reader(filename, content)
    try:
        with _reading:
            text, links = read(content)
    except AptumError:
        raise
    except LimitReachedError as error:
        raise AptumError(TOO_COMPLEX) from error
    except Exception as error:
        raise AptumError(DAMAGED_FILE) from error
    return _build_result(text, links)


def _check_size(content: bytes) -> None:
    if not content:
        raise AptumError(EMPTY_FILE)
    if len(content) > MAX_FILE_BYTES:
        raise AptumError(FILE_TOO_LARGE)


def _pick_reader(filename: str, content: bytes):
    extension = PurePath(filename).suffix.lower()
    if content.startswith(OLE_SIGNATURE) and OLE_ENCRYPTED_STREAM in content:
        raise AptumError(PASSWORD_PROTECTED)
    if extension == ".docx" and content.startswith(ZIP_SIGNATURE):
        return _read_docx
    if extension == ".pdf" and PDF_SIGNATURE in content[:PDF_SIGNATURE_WINDOW]:
        return _read_pdf
    raise AptumError(UNSUPPORTED_TYPE)


def _build_result(text: str, links: Iterable[str]) -> str:
    body = _normalise(text)
    if not body:
        raise AptumError(NO_TEXT)
    web_links = [link for link in map(_normalise, links) if link.lower().startswith(WEB_LINK_PREFIXES)]
    result = "\n".join([body, *dict.fromkeys(web_links)])
    _check_text_length(result)
    return result


def _check_text_length(text: str) -> None:
    if len(text) > MAX_TEXT_CHARS:
        raise AptumError(TOO_MUCH_TEXT)


def _normalise(text: str) -> str:
    composed = unicodedata.normalize("NFC", text)
    lines = (_clean_line(line) for line in composed.splitlines())
    return re.sub(r"\n{3,}", "\n\n", "\n".join(lines)).strip()


def _clean_line(line: str) -> str:
    return "".join(map(_clean_char, line)).rstrip()


def _clean_char(char: str) -> str:
    category = unicodedata.category(char)
    if char == "\t" or not category.startswith("C"):
        return char
    return " " if category == "Co" else ""


def _stop_after(seconds: float):
    deadline = monotonic() + seconds

    def check(*_) -> None:
        if monotonic() > deadline:
            raise AptumError(TOO_COMPLEX)

    return check


def _read_pdf(content: bytes) -> tuple[str, list[str]]:
    with apply_configuration(**PDF_LIMITS):
        reader = PdfReader(io.BytesIO(content))
        _unlock_pdf(reader)
        if len(reader.pages) > MAX_PDF_PAGES:
            raise AptumError(TOO_MANY_PAGES)
        check_time = _stop_after(MAX_READING_SECONDS)
        texts: list[str] = []
        links: list[str] = []
        for page in reader.pages:
            check_time()
            texts.append(page.extract_text(visitor_operand_before=check_time))
            _check_text_length(_normalise("\n".join(texts)))
            links.extend(_page_links(page))
        return "\n".join(texts), links


def _unlock_pdf(reader: PdfReader) -> None:
    if reader.is_encrypted and reader.decrypt("") == PasswordType.NOT_DECRYPTED:
        raise AptumError(PASSWORD_PROTECTED)


def _page_links(page) -> Iterator[str]:
    for reference in page.get("/Annots") or []:
        action = reference.get_object().get("/A")
        if action is None:
            continue
        uri = action.get_object().get("/URI")
        if isinstance(uri, str):
            yield uri


def _read_docx(content: bytes) -> tuple[str, list[str]]:
    document = Document(_unpack_safely(content))
    headers = _related_parts(document.part, RELATIONSHIP_TYPE.HEADER)
    footers = _related_parts(document.part, RELATIONSHIP_TYPE.FOOTER)
    header_texts = dict.fromkeys(_element_text(part.element) for part in headers)
    footer_texts = dict.fromkeys(_element_text(part.element) for part in footers)
    text = "".join([*header_texts, _element_text(document.element.body), *footer_texts])
    links = [link for part in (*headers, document.part, *footers) for link in _part_links(part)]
    return text, links


def _unpack_safely(content: bytes) -> io.BytesIO:
    unpacked = io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(content)) as source:
        entries = source.infolist()
        _check_zip(entries)
        with zipfile.ZipFile(unpacked, "w", zipfile.ZIP_STORED) as target:
            for entry in entries:
                target.writestr(entry.filename, _read_in_chunks(source, entry))
    unpacked.seek(0)
    return unpacked


def _check_zip(entries: list[zipfile.ZipInfo]) -> None:
    if len(entries) > MAX_DOCX_ENTRIES or sum(entry.file_size for entry in entries) > MAX_DOCX_UNCOMPRESSED_BYTES:
        raise AptumError(TOO_COMPLEX)
    if sum(entry.file_size for entry in entries if entry.filename.lower().endswith(XML_EXTENSIONS)) > MAX_DOCX_XML_BYTES:
        raise AptumError(TOO_COMPLEX)
    if any(entry.flag_bits & 0x1 for entry in entries):
        raise AptumError(PASSWORD_PROTECTED)
    if any(entry.compress_type not in SAFE_ZIP_COMPRESSIONS for entry in entries):
        raise AptumError(DAMAGED_FILE)
    if DOCX_MAIN_PART not in {entry.filename for entry in entries}:
        raise AptumError(UNSUPPORTED_TYPE)


def _read_in_chunks(source: zipfile.ZipFile, entry: zipfile.ZipInfo) -> bytes:
    with source.open(entry) as stream:
        return b"".join(iter(lambda: stream.read(ZIP_CHUNK_BYTES), b""))


def _related_parts(part, relationship_type: str) -> list:
    return [rel.target_part for rel in part.rels.values() if rel.reltype == relationship_type]


def _part_links(part) -> list[str]:
    return [rel.target_ref for rel in part.rels.values() if rel.reltype == RELATIONSHIP_TYPE.HYPERLINK]


def _element_text(element) -> str:
    pieces: list[str] = []
    _collect_text(element, pieces)
    return "".join(pieces)


def _collect_text(element, pieces: list[str]) -> None:
    if element.tag in SKIPPED_TAGS:
        return
    is_paragraph = element.tag == qn("w:p")
    if is_paragraph and pieces and not pieces[-1].endswith("\n"):
        pieces.append("\n")
    if element.tag == qn("w:t"):
        pieces.append(element.text or "")
    elif element.tag in BREAK_TEXT:
        pieces.append(BREAK_TEXT[element.tag])
    for child in element:
        _collect_text(child, pieces)
    if is_paragraph:
        pieces.append("\n")
