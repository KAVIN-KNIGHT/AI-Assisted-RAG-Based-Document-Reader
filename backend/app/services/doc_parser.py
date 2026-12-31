import io
import logging
from pypdf import PdfReader
import docx
from docx.table import Table

logger = logging.getLogger(__name__)


def docx_blocks(container) -> list[str]:
    parts = []
    for block in container.iter_inner_content():
        if isinstance(block, Table):
            parts.extend(" | ".join(cell.text.strip() for cell in row.cells) for row in block.rows)
        elif block.text.strip():
            parts.append(block.text)
    return parts

def clean_text(text: str) -> str:
    if not text:
        return ""
    # Normalize carriage returns and non-breaking spaces
    text = text.replace("\r\n", "\n").replace("\r", "\n").replace("\xa0", " ")
    paragraphs = [" ".join(line.split()) for line in text.split("\n")]
    cleaned = "\n".join(paragraphs)
    return "\n\n".join(part.strip() for part in cleaned.split("\n\n") if part.strip())

def extract_text_from_pdf(file_bytes: bytes) -> str:
    try:
        pdf_file = io.BytesIO(file_bytes)
        reader = PdfReader(pdf_file)
        pages_text = []
        if reader.is_encrypted:
            raise ValueError("PDF is encrypted; remove its password before uploading.")
        for page in reader.pages:
            page_text = page.extract_text()
            if page_text:
                pages_text.append(page_text)
        return "\n\n".join(pages_text)
    except Exception as e:
        logger.error(f"Error parsing PDF file: {e}")
        raise ValueError(f"Failed to parse PDF: {str(e)}")

def extract_text_from_docx(file_bytes: bytes) -> str:
    try:
        docx_file = io.BytesIO(file_bytes)
        document = docx.Document(docx_file)
        parts = []
        for section in document.sections:
            parts.extend(docx_blocks(section.header))
        parts.extend(docx_blocks(document))
        for section in document.sections:
            parts.extend(docx_blocks(section.footer))
        return "\n\n".join(parts)
    except Exception as e:
        logger.error(f"Error parsing DOCX file: {e}")
        raise ValueError(f"Failed to parse DOCX: {str(e)}")

def extract_document_text(filename: str, file_bytes: bytes) -> str:
    lower_name = filename.lower()
    if lower_name.endswith(".pdf"):
        raw_text = extract_text_from_pdf(file_bytes)
    elif lower_name.endswith(".docx"):
        raw_text = extract_text_from_docx(file_bytes)
    else:
        raise ValueError("Unsupported file format. Only PDF and DOCX files are allowed.")
    
    return clean_text(raw_text)
