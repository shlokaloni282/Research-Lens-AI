"""
FastAPI Routes for Research Paper Question Answering.
"""

from typing import Optional

from fastapi import APIRouter, Header, HTTPException

from backend.app.schemas.qa import AnswerResponse, ComparisonRequest, ComparisonResponse, QuestionRequest
from backend.app.services.qa_service import (
    GeminiProvider,
    LLMError,
    answer_research_question,
    compare_research_papers,
)


router = APIRouter(
    prefix="/qa",
    tags=["Question Answering"],
)


def _resolve_request_provider(x_gemini_api_key: Optional[str]) -> Optional[GeminiProvider]:
    """
    If the caller supplies X-Gemini-Api-Key, validate and build a per-request
    GeminiProvider without persisting or logging the key. Returns None to fall
    back to the server's configured default provider.
    """
    if x_gemini_api_key is None:
        return None
    cleaned = x_gemini_api_key.strip()
    if not cleaned:
        return None
    if len(cleaned) < 20 or len(cleaned) > 256 or any(ch.isspace() for ch in cleaned):
        raise HTTPException(
            status_code=400,
            detail="Invalid Gemini API key format in X-Gemini-Api-Key header.",
        )
    return GeminiProvider(api_key=cleaned)


def _redact_secret(message: str, secret: Optional[str]) -> str:
    if secret and secret.strip():
        return message.replace(secret.strip(), "[REDACTED]")
    return message


@router.post("/ask", response_model=AnswerResponse)
async def ask_question(
    request: QuestionRequest,
    x_gemini_api_key: Optional[str] = Header(default=None, alias="X-Gemini-Api-Key"),
):
    """
    Asks a question grounded in uploaded research paper content.

    - Retrieves top-k relevant chunks matching the question.
    - Prompts the LLM with strict grounding constraints.
    - Returns verified citations (paper and page numbers).
    - Abstains if evidence is insufficient.
    - Optional BYOK header: X-Gemini-Api-Key (never logged or persisted).
    """
    provider = _resolve_request_provider(x_gemini_api_key)
    try:
        response = await answer_research_question(
            question=request.question,
            top_k=request.top_k,
            paper_id=request.paper_id,
            paper_ids=request.paper_ids,
            source_filename=request.source_filename,
            llm_provider=provider,
            include_diagnostics=request.include_diagnostics,
            diagnostic_text_max_chars=request.diagnostic_text_max_chars,
        )
        return response
    except ValueError as exc:
        raise HTTPException(status_code=500, detail=_redact_secret(str(exc), x_gemini_api_key))
    except LLMError as exc:
        raise HTTPException(status_code=502, detail=_redact_secret(str(exc), x_gemini_api_key))
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=_redact_secret(f"Failed to generate answer: {exc}", x_gemini_api_key),
        )


@router.post("/compare", response_model=ComparisonResponse)
async def compare_papers(
    request: ComparisonRequest,
    x_gemini_api_key: Optional[str] = Header(default=None, alias="X-Gemini-Api-Key"),
):
    """Compares selected papers using retrieved evidence and verified provenance."""
    if len(set(request.paper_ids)) > request.top_k:
        raise HTTPException(
            status_code=422,
            detail="top_k must be at least the number of unique paper_ids.",
        )
    provider = _resolve_request_provider(x_gemini_api_key)
    try:
        return await compare_research_papers(
            question=request.question,
            paper_ids=request.paper_ids,
            top_k=request.top_k,
            llm_provider=provider,
            include_diagnostics=request.include_diagnostics,
            diagnostic_text_max_chars=request.diagnostic_text_max_chars,
        )
    except ValueError as exc:
        raise HTTPException(status_code=500, detail=_redact_secret(str(exc), x_gemini_api_key))
    except LLMError as exc:
        raise HTTPException(status_code=502, detail=_redact_secret(str(exc), x_gemini_api_key))
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=_redact_secret(f"Failed to compare papers: {exc}", x_gemini_api_key),
        )
