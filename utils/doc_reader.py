from __future__ import annotations

from io import BytesIO
from typing import Any

from docx import Document
from docx.table import Table


def _blocks_text(container: Any) -> list[str]:
    parts = []
    for block in container.iter_inner_content():
        if isinstance(block, Table):
            parts.extend(" | ".join(cell.text.strip() for cell in row.cells) for row in block.rows)
        elif block.text.strip():
            parts.append(block.text)
    return parts


def extract_text_from_docx(uploaded_file: Any) -> str:
    """Extract text from a DOCX file-like object."""

    try:
        uploaded_file.seek(0)
        document = Document(uploaded_file)
        parts = []
        for section in document.sections:
            parts.extend(_blocks_text(section.header))
        parts.extend(_blocks_text(document))
        for section in document.sections:
            parts.extend(_blocks_text(section.footer))
        return "\n\n".join(parts)
    except Exception as exc:
        raise ValueError("Invalid DOCX file.") from exc


def extract_text_from_docx_bytes(data: bytes) -> str:
    return extract_text_from_docx(BytesIO(data))
