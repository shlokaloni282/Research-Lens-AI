"""Shared PDF text and Markdown extraction helpers using PyMuPDF."""

from pathlib import Path
from typing import Dict, List, Literal, Tuple, Union

import fitz

ParserMode = Literal["text", "markdown", "hybrid"]


class PDFEncryptedError(Exception):
    """Raised when a PDF is password-protected."""


class PDFCorruptError(Exception):
    """Raised when a PDF cannot be opened or parsed."""


def _page_has_tables(page: "fitz.Page") -> bool:
    """Quick check for structured tables on a page to trigger Markdown extraction."""
    try:
        finder = page.find_tables()
        return bool(finder and getattr(finder, "tables", None))
    except Exception:
        return False


def _extract_markdown_pages(
    document: "fitz.Document",
    page_indices: List[int],
) -> Dict[int, str]:
    """
    Runs pymupdf4llm on the specified 0-based page indices with images disabled.
    Returns a mapping of 0-based page index -> Markdown text.
    """
    if not page_indices:
        return {}
    import pymupdf4llm

    try:
        chunks = pymupdf4llm.to_markdown(
            document,
            pages=page_indices,
            page_chunks=True,
            write_images=False,
            show_progress=False,
            use_ocr=False,
        )
    except TypeError:
        chunks = pymupdf4llm.to_markdown(
            document,
            pages=page_indices,
            page_chunks=True,
            write_images=False,
            show_progress=False,
        )
    out: Dict[int, str] = {}
    for idx, item in enumerate(chunks):
        # pymupdf4llm page_chunks metadata uses 1-based page numbers when available
        meta = item.get("metadata") if isinstance(item, dict) else None
        page_num = meta.get("page") if isinstance(meta, dict) else None
        if isinstance(page_num, int) and 1 <= page_num <= len(document):
            out[page_num - 1] = item.get("text", "") if isinstance(item, dict) else str(item)
        elif idx < len(page_indices):
            out[page_indices[idx]] = item.get("text", "") if isinstance(item, dict) else str(item)
    return out


def _extract_from_document(
    document: "fitz.Document",
    parser: ParserMode = "text",
) -> List[Dict[str, object]]:
    if parser not in ("text", "markdown", "hybrid"):
        raise ValueError("Unsupported parser mode. Use 'text', 'markdown', or 'hybrid'.")

    total = len(document)
    if parser == "text":
        return [
            {"page_number": i + 1, "text": document[i].get_text("text")}
            for i in range(total)
        ]

    if parser == "markdown":
        md_map = _extract_markdown_pages(document, list(range(total)))
        return [
            {
                "page_number": i + 1,
                "text": md_map.get(i) or document[i].get_text("text"),
            }
            for i in range(total)
        ]

    # Hybrid mode: fast plain text for prose pages, Markdown only where tables exist
    table_indices = [i for i in range(total) if _page_has_tables(document[i])]
    md_map = _extract_markdown_pages(document, table_indices) if table_indices else {}
    return [
        {
            "page_number": i + 1,
            "text": md_map[i] if i in md_map and md_map[i].strip() else document[i].get_text("text"),
        }
        for i in range(total)
    ]


def extract_pages_from_bytes(
    content: bytes,
    parser: ParserMode = "text",
) -> Tuple[List[Dict[str, object]], int]:
    """Extracts page-numbered text or Markdown from raw PDF bytes."""
    try:
        document = fitz.open(stream=content, filetype="pdf")
    except (fitz.FileDataError, RuntimeError) as exc:
        raise PDFCorruptError("Could not process this PDF.") from exc

    try:
        if document.is_encrypted:
            raise PDFEncryptedError("Password-protected PDFs are not supported.")

        pages = _extract_from_document(document, parser=parser)
        return pages, len(document)
    finally:
        document.close()


def extract_pages_from_path(
    pdf_path: Union[str, Path],
    parser: ParserMode = "text",
) -> List[Dict[str, object]]:
    """Extracts page-numbered text or Markdown from a PDF file path."""
    path = Path(pdf_path)
    if not path.exists():
        raise FileNotFoundError(f"PDF not found at: {pdf_path}")

    with fitz.open(str(path)) as document:
        return _extract_from_document(document, parser=parser)
