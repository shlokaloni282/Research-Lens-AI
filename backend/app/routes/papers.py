import hashlib
import threading
from typing import Dict, Tuple
from uuid import uuid4

import anyio
from fastapi import APIRouter, UploadFile, File, HTTPException, Query

from backend.app.services.chunking import chunk_pages
from backend.app.services.pdf_service import (
    PDFCorruptError,
    PDFEncryptedError,
    ParserMode,
    extract_pages_from_bytes,
)
from backend.app.services.retrieval import get_default_vector_index


router = APIRouter(
    prefix="/papers",
    tags=["Research Papers"],
)

MAX_FILE_SIZE = 20 * 1024 * 1024

# Thread-safe SHA-256 deduplication cache keyed by (digest, parser, strategy, chunk_size, overlap)
_CACHE_LOCK = threading.RLock()
_PAPER_CACHE: Dict[Tuple[str, str, str, int, int], dict] = {}


def _build_upload_response(entry: dict, include_content: bool, cached: bool) -> dict:
    payload = {
        "filename": entry["filename"],
        "total_pages": entry["total_pages"],
        "paper_id": entry["paper_id"],
        "chunking_method": entry["chunking_method"],
        "parser": entry["parser"],
        "chunk_size": entry["chunk_size"],
        "overlap": entry["overlap"],
        "chunk_count": len(entry["chunks"]),
        "cached": cached,
    }
    if include_content:
        payload["pages"] = entry["pages"]
        payload["chunks"] = entry["chunks"]
    return payload


def _process_and_index_paper(
    content: bytes,
    filename: str,
    strategy: str,
    chunk_size: int,
    overlap: int,
    parser: ParserMode,
    include_content: bool,
) -> dict:
    """CPU-bound PDF extraction, chunking, and embedding with SHA-256 deduplication."""
    digest = hashlib.sha256(content).hexdigest()
    cache_key = (digest, parser, strategy, chunk_size, overlap)
    index = get_default_vector_index()

    with _CACHE_LOCK:
        cached_entry = _PAPER_CACHE.get(cache_key)

    if cached_entry is not None:
        # Ensure the cached paper is still present in the active vector index
        # (handles index.clear() or server-side resets cleanly).
        if cached_entry["paper_id"] in index.get_paper_ids():
            return _build_upload_response(
                cached_entry, include_content=include_content, cached=True
            )

    pages, total_pages = extract_pages_from_bytes(content, parser=parser)
    paper_id = str(uuid4())
    chunks = chunk_pages(
        pages=pages,
        paper_id=paper_id,
        source_filename=filename,
        strategy=strategy,
        chunk_size=chunk_size,
        overlap=overlap,
    )
    index.add_chunks(chunks)

    entry = {
        "filename": filename,
        "total_pages": total_pages,
        "pages": pages,
        "chunks": chunks,
        "paper_id": paper_id,
        "chunking_method": strategy,
        "parser": parser,
        "chunk_size": chunk_size,
        "overlap": overlap,
    }
    with _CACHE_LOCK:
        _PAPER_CACHE[cache_key] = entry

    return _build_upload_response(entry, include_content=include_content, cached=False)


@router.post("/upload")
async def upload_paper(
    file: UploadFile = File(...),
    strategy: str = Query(
        default="recursive",
        pattern="^(fixed|recursive|semantic)$",
    ),
    chunk_size: int = Query(default=500, ge=1, le=5000),
    overlap: int = Query(default=50, ge=0, le=4999),
    parser: ParserMode = Query(
        default="text",
        pattern="^(text|markdown|hybrid)$",
    ),
    include_content: bool = Query(default=True),
):
    try:
        if overlap >= chunk_size:
            raise HTTPException(
                status_code=422,
                detail="overlap must be smaller than chunk_size.",
            )

        if not file.filename or not file.filename.lower().endswith(".pdf"):
            raise HTTPException(
                status_code=400,
                detail="Only PDF files are supported.",
            )

        content = await file.read(MAX_FILE_SIZE + 1)

        if len(content) > MAX_FILE_SIZE:
            raise HTTPException(
                status_code=413,
                detail="PDF must not exceed 20 MB.",
            )

        if not content.startswith(b"%PDF-"):
            raise HTTPException(
                status_code=400,
                detail="Invalid PDF file.",
            )

        try:
            return await anyio.to_thread.run_sync(
                _process_and_index_paper,
                content,
                file.filename,
                strategy,
                chunk_size,
                overlap,
                parser,
                include_content,
            )
        except PDFCorruptError as exc:
            raise HTTPException(
                status_code=400,
                detail=str(exc),
            ) from exc
        except PDFEncryptedError as exc:
            raise HTTPException(
                status_code=400,
                detail=str(exc),
            ) from exc
    finally:
        await file.close()
