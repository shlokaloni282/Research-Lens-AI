"""
Unit and Integration Tests for Stage 3 Question Answering & Grounded Generation.
"""

import asyncio
import pytest
from typing import cast
from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.schemas.qa import QuestionRequest
from backend.app.services.qa_service import (
    ABSTENTION_MESSAGE,
    GeminiProvider,
    LLMError,
    MockLLMProvider,
    answer_research_question,
    build_rag_prompt,
    extract_and_verify_citations,
    is_abstention,
)
from backend.app.services.retrieval import InMemoryVectorIndex


# ---------------------------------------------------------------------------
# Fixtures
# ---------------------------------------------------------------------------

class MockVectorIndex:
    """Fast, lightweight mock vector index for QA service unit tests."""
    def __init__(self, chunks=None):
        self._chunks = chunks or []

    def search(
        self,
        query: str,
        top_k: int = 5,
        paper_id=None,
        paper_ids=None,
        source_filename=None,
    ):
        if not self._chunks:
            return []
        if paper_ids is not None and len(paper_ids) == 0:
            return []
        results = []
        for c in self._chunks:
            if paper_id is not None and c.get("paper_id") != paper_id:
                continue
            if paper_ids is not None and c.get("paper_id") not in paper_ids:
                continue
            if source_filename is not None and c.get("source_filename") != source_filename:
                continue
            item = dict(c)
            item["score"] = 0.95
            results.append(item)
        return results[:top_k]


class OverviewMockVectorIndex(MockVectorIndex):
    def __init__(self, chunks, opening_chunks):
        super().__init__(chunks)
        self._opening_chunks = opening_chunks

    def get_first_page_chunks(self, **kwargs):
        return self._opening_chunks


@pytest.fixture
def populated_index():
    chunks = [
        {
            "chunk_id": "chunk_p3",
            "paper_id": "paper_rng",
            "source_filename": "rng_paper.pdf",
            "page_number": 3,
            "chunking_method": "semantic",
            "text": "The power dissipation is 23.4 mW at maximal clock rate = 100 MHz. The core area is 37x37 um2.",
        },
        {
            "chunk_id": "chunk_p4",
            "paper_id": "paper_rng",
            "source_filename": "rng_paper.pdf",
            "page_number": 4,
            "chunking_method": "semantic",
            "text": "Monobit Test: The test is passed if 9,654 < X < 10,346 in a 20,000 bit stream.",
        },
    ]
    return MockVectorIndex(chunks)


# ---------------------------------------------------------------------------
# Unit Tests: Prompt Building & Citation Verification
# ---------------------------------------------------------------------------

def test_build_rag_prompt():
    chunks = [
        {"source_filename": "test.pdf", "page_number": 1, "text": "Sample text here."}
    ]
    prompt = build_rag_prompt("What is this?", chunks)
    assert "test.pdf" in prompt
    assert "Page: 1" in prompt
    assert "What is this?" in prompt
    assert "NEVER invent citations" in prompt


def test_extract_and_verify_valid_citations():
    retrieved_chunks = [
        {"source_filename": "rng_paper.pdf", "page_number": 3, "chunk_id": "c1", "score": 0.85},
        {"source_filename": "rng_paper.pdf", "page_number": 4, "chunk_id": "c2", "score": 0.72},
    ]
    answer = "The power is 23.4 mW [Paper: rng_paper.pdf, Page: 3], and the test is passed [rng_paper.pdf, Page 4]."
    citations = extract_and_verify_citations(answer, retrieved_chunks)

    assert len(citations) == 2
    pages = {c.page_number for c in citations}
    assert pages == {3, 4}
    assert all(c.source_filename == "rng_paper.pdf" for c in citations)


def test_hallucinated_citations_are_rejected():
    retrieved_chunks = [
        {"source_filename": "rng_paper.pdf", "page_number": 3, "chunk_id": "c1"},
    ]
    # The LLM hallucinates Page 99 which was never retrieved
    answer = "The battery lifetime is 10 hours [Paper: rng_paper.pdf, Page: 99]."
    citations = extract_and_verify_citations(answer, retrieved_chunks)

    # Page 99 must NOT be in the verified citations list, and no fallback citation should be fabricated!
    assert citations == []


def test_is_abstention_detector():
    assert is_abstention("The provided paper context does not contain sufficient information to answer this question.")
    assert is_abstention("This is not specified in the provided context.")
    assert is_abstention("I cannot answer from the provided context.")
    assert not is_abstention("The power dissipation is 23.4 mW at 100 MHz [Page 3].")
    assert not is_abstention(
        "The power dissipation is 23.4 mW at 100 MHz [Paper: rng_paper.pdf, Page: 3]. "
        "The operating voltage is not specified."
    )
    assert not is_abstention(
        "The method achieves 91% accuracy [Paper: rng_paper.pdf, Page: 3], "
        "though there is insufficient information on latency."
    )
    assert is_abstention(
        f"{ABSTENTION_MESSAGE} Note: Page 3 [Paper: rng_paper.pdf, Page: 3] only covers setup."
    )


# ---------------------------------------------------------------------------
# Core Service Tests: answer_research_question
# ---------------------------------------------------------------------------

def test_answer_generation_grounded_success(populated_index):
    mock_llm = MockLLMProvider(
        response_generator="The power dissipation is 23.4 mW at 100 MHz [Paper: rng_paper.pdf, Page: 3]."
    )

    response = asyncio.run(
        answer_research_question(
            question="What is the power dissipation?",
            vector_index=populated_index,
            llm_provider=mock_llm,
        )
    )

    assert response.has_sufficient_evidence is True
    assert "23.4 mW" in response.answer
    assert len(response.citations) >= 1
    assert response.citations[0].page_number == 3
    assert response.citations[0].source_filename == "rng_paper.pdf"
    assert response.retrieved_chunks_count > 0


def test_missing_evidence_empty_index_abstains():
    empty_index = MockVectorIndex([])
    # LLM should not even be called
    mock_llm = MockLLMProvider(response_generator="I should not be called")

    response = asyncio.run(
        answer_research_question(
            question="What is the power dissipation?",
            vector_index=cast(InMemoryVectorIndex, empty_index),
            llm_provider=mock_llm,
            include_diagnostics=True,
        )
    )

    assert response.has_sufficient_evidence is False
    assert response.answer == ABSTENTION_MESSAGE
    assert response.abstention_reason == "No indexed chunks matched the selected paper filter."
    assert response.citations == []
    assert response.retrieved_chunks_count == 0
    assert response.diagnostics is not None
    assert response.diagnostics.retrieved_chunks == []


def _overview_chunk(chunk_id, page_number, text):
    return {
        "chunk_id": chunk_id,
        "paper_id": "paper_overview",
        "source_filename": "overview.pdf",
        "page_number": page_number,
        "text": text,
    }


def test_overview_retrieval_keeps_all_ranked_top_k_chunks():
    ranked_chunks = [
        _overview_chunk(f"rank-{rank}", rank + 1, f"Ranked result {rank}")
        for rank in range(5)
    ]
    opening_chunks = [
        _overview_chunk("opening-a", 1, "Opening context A"),
        _overview_chunk("opening-b", 1, "Opening context B"),
        _overview_chunk("opening-c", 1, "Opening context C"),
        _overview_chunk("opening-d", 1, "Opening context D"),
        _overview_chunk("opening-e", 1, "Opening context E"),
    ]
    index = OverviewMockVectorIndex(ranked_chunks, opening_chunks)
    mock_llm = MockLLMProvider(response_generator=ABSTENTION_MESSAGE)

    response = asyncio.run(
        answer_research_question(
            question="What are the three data sources used in this study?",
            top_k=5,
            paper_ids=["paper_overview"],
            vector_index=cast(InMemoryVectorIndex, index),
            llm_provider=mock_llm,
            include_diagnostics=True,
        )
    )

    assert response.retrieved_chunks_count == 9
    retrieved_ids = [
        chunk.chunk_id for chunk in response.diagnostics.retrieved_chunks
    ]
    assert retrieved_ids[:4] == [
        "opening-a",
        "opening-b",
        "opening-c",
        "opening-d",
    ]
    assert set(retrieved_ids[4:]) == {f"rank-{rank}" for rank in range(5)}


def test_overview_supplement_deduplicates_by_chunk_id():
    ranked_chunks = [
        _overview_chunk(f"rank-{rank}", rank + 2, f"Ranked result {rank}")
        for rank in range(5)
    ]
    opening_chunks = [
        ranked_chunks[0],
        _overview_chunk("opening-a", 1, "Opening context A"),
        _overview_chunk("opening-a", 1, "Duplicate opening context A"),
    ]
    index = OverviewMockVectorIndex(ranked_chunks, opening_chunks)

    response = asyncio.run(
        answer_research_question(
            question="What are the three data sources used in this study?",
            top_k=5,
            paper_ids=["paper_overview"],
            vector_index=cast(InMemoryVectorIndex, index),
            llm_provider=MockLLMProvider(response_generator=ABSTENTION_MESSAGE),
            include_diagnostics=True,
        )
    )

    retrieved_ids = [
        chunk.chunk_id for chunk in response.diagnostics.retrieved_chunks
    ]
    assert len(retrieved_ids) == 6
    assert retrieved_ids.count("rank-0") == 1
    assert retrieved_ids.count("opening-a") == 1


def test_overview_chunks_do_not_displace_relevant_ranked_evidence():
    ranked_chunks = [
        _overview_chunk(f"rank-{rank}", rank + 1, f"Unrelated ranked result {rank}")
        for rank in range(4)
    ]
    ranked_chunks.append(
        _overview_chunk(
            "relevant-rank-5",
            6,
            "The three data sources used in this study were records, surveys, and interviews.",
        )
    )
    opening_chunks = [
        _overview_chunk("opening-a", 1, "General opening context A"),
        _overview_chunk("opening-b", 1, "General opening context B"),
    ]
    index = OverviewMockVectorIndex(ranked_chunks, opening_chunks)
    mock_llm = MockLLMProvider(
        response_generator=lambda prompt: (
            "The sources were records, surveys, and interviews "
            "[Paper: overview.pdf, Page: 6]."
            if "The three data sources used in this study were records, surveys, and interviews."
            in prompt
            else ABSTENTION_MESSAGE
        )
    )

    response = asyncio.run(
        answer_research_question(
            question="What are the three data sources used in this study?",
            top_k=5,
            paper_ids=["paper_overview"],
            vector_index=cast(InMemoryVectorIndex, index),
            llm_provider=mock_llm,
        )
    )

    assert response.has_sufficient_evidence is True
    assert response.citations[0].page_number == 6


def test_answer_generation_passes_selected_paper_ids(populated_index):
    mock_llm = MockLLMProvider(
        response_generator="The power dissipation is 23.4 mW [Paper: rng_paper.pdf, Page: 3]."
    )

    response = asyncio.run(
        answer_research_question(
            question="What is the power dissipation?",
            paper_ids=["paper_rng"],
            vector_index=populated_index,
            llm_provider=mock_llm,
        )
    )

    assert response.has_sufficient_evidence is True
    assert response.retrieved_chunks_count > 0


def test_answer_generation_empty_paper_ids_abstains(populated_index):
    mock_llm = MockLLMProvider(response_generator="I should not be called")

    response = asyncio.run(
        answer_research_question(
            question="What is the power dissipation?",
            paper_ids=[],
            vector_index=populated_index,
            llm_provider=mock_llm,
        )
    )

    assert response.has_sufficient_evidence is False
    assert response.answer == ABSTENTION_MESSAGE
    assert response.citations == []
    assert response.retrieved_chunks_count == 0


def test_unanswerable_question_llm_abstains(populated_index):
    # LLM determines the question cannot be answered from the retrieved context
    mock_llm = MockLLMProvider(
        response_generator="The provided paper context does not contain sufficient information to answer this question."
    )

    response = asyncio.run(
        answer_research_question(
            question="What is the measured battery lifetime in hours?",
            vector_index=populated_index,
            llm_provider=mock_llm,
        )
    )

    assert response.has_sufficient_evidence is False
    assert ABSTENTION_MESSAGE in response.answer
    assert response.abstention_reason == ABSTENTION_MESSAGE
    assert response.citations == []


def test_partial_answer_not_overwritten_as_abstention(populated_index):
    mock_llm = MockLLMProvider(
        response_generator=(
            "The power dissipation is 23.4 mW at 100 MHz [Paper: rng_paper.pdf, Page: 3]. "
            "The operating voltage is not specified."
        )
    )

    response = asyncio.run(
        answer_research_question(
            question="What are the power dissipation and operating voltage?",
            vector_index=populated_index,
            llm_provider=mock_llm,
        )
    )

    assert response.has_sufficient_evidence is True
    assert "23.4 mW" in response.answer
    assert len(response.citations) == 1
    assert response.citations[0].page_number == 3


# ---------------------------------------------------------------------------
# Gemini Provider Tests
# ---------------------------------------------------------------------------

def test_gemini_provider_requires_api_key(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.delenv("GOOGLE_API_KEY", raising=False)

    with pytest.raises(ValueError, match="Gemini API key not found"):
        GeminiProvider(api_key=None)


def test_gemini_provider_default_model_and_override(monkeypatch):
    monkeypatch.delenv("GEMINI_MODEL", raising=False)
    default_provider = GeminiProvider(api_key="fake-test-key")
    assert default_provider.model == "gemini-3.5-flash-lite"
    assert default_provider.api_url == (
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent"
    )

    monkeypatch.setenv("GEMINI_MODEL", "gemini-custom-test")
    env_provider = GeminiProvider(api_key="fake-test-key")
    assert env_provider.model == "gemini-custom-test"
    assert env_provider.api_url.endswith("/v1beta/models/gemini-custom-test:generateContent")


def test_gemini_provider_mocked_network(monkeypatch):
    # Mock httpx.Client to simulate successful Gemini REST API response
    class MockResponse:
        status_code = 200
        def json(self):
            return {
                "candidates": [
                    {
                        "content": {
                            "parts": [{"text": "Grounded answer from Gemini."}]
                        }
                    }
                ]
            }

    class MockClient:
        def __init__(self, *args, **kwargs):
            pass
        def __enter__(self):
            return self
        def __exit__(self, *args):
            pass
        def post(self, url, **kwargs):
            return MockResponse()

    monkeypatch.setattr("httpx.Client", MockClient)

    provider = GeminiProvider(api_key="fake-test-key")
    result = provider.generate("Test prompt")
    assert result == "Grounded answer from Gemini."


def test_gemini_provider_error_handling(monkeypatch):
    class ErrorResponse:
        status_code = 403
        text = "API key not valid."
        headers = {}

    class MockClient:
        calls = 0

        def __init__(self, *args, **kwargs):
            pass
        def __enter__(self):
            return self
        def __exit__(self, *args):
            pass
        def post(self, url, **kwargs):
            type(self).calls += 1
            return ErrorResponse()

    monkeypatch.setattr("httpx.Client", MockClient)

    provider = GeminiProvider(api_key="bad-key")
    with pytest.raises(LLMError, match="Gemini API error"):
        provider.generate("Test prompt")
    assert MockClient.calls == 1


def test_gemini_provider_retries_503_then_succeeds(monkeypatch):
    class MockResponse:
        def __init__(self, status_code, headers=None):
            self.status_code = status_code
            self.headers = headers or {}
            self.text = "temporarily unavailable"

        def json(self):
            return {
                "candidates": [
                    {"content": {"parts": [{"text": "Recovered answer."}]}}
                ]
            }

    class MockClient:
        calls = 0

        def __init__(self, *args, **kwargs):
            pass
        def __enter__(self):
            return self
        def __exit__(self, *args):
            pass
        def post(self, url, **kwargs):
            type(self).calls += 1
            if type(self).calls == 1:
                return MockResponse(503, {"Retry-After": "120"})
            return MockResponse(200)

    delays = []
    monkeypatch.setattr("httpx.Client", MockClient)
    monkeypatch.setattr(
        "backend.app.services.qa_service.time.sleep", delays.append
    )

    provider = GeminiProvider(api_key="fake-test-key")
    assert provider.generate("Test prompt") == "Recovered answer."
    assert MockClient.calls == 2
    assert delays == [10.0]


def test_gemini_provider_retry_exhaustion(monkeypatch):
    class ErrorResponse:
        status_code = 503
        text = "temporarily unavailable"
        headers = {}

    class MockClient:
        calls = 0

        def __init__(self, *args, **kwargs):
            pass
        def __enter__(self):
            return self
        def __exit__(self, *args):
            pass
        def post(self, url, **kwargs):
            type(self).calls += 1
            return ErrorResponse()

    delays = []
    monkeypatch.setattr("httpx.Client", MockClient)
    monkeypatch.setattr(
        "backend.app.services.qa_service.time.sleep", delays.append
    )

    provider = GeminiProvider(api_key="fake-test-key")
    with pytest.raises(LLMError, match=r"Gemini API error \(503\) after 3 attempts"):
        provider.generate("Test prompt")
    assert MockClient.calls == 3
    assert len(delays) == 2
    assert 0.0 <= delays[0] <= 0.5
    assert 0.0 <= delays[1] <= 1.0


def test_gemini_provider_async_retries_503_then_succeeds(monkeypatch):
    class MockResponse:
        def __init__(self, status_code):
            self.status_code = status_code
            self.headers = {}
            self.text = "temporarily unavailable"

        def json(self):
            return {
                "candidates": [
                    {"content": {"parts": [{"text": "Recovered async answer."}]}}
                ]
            }

    class MockClient:
        calls = 0

        def __init__(self, *args, **kwargs):
            pass
        async def __aenter__(self):
            return self
        async def __aexit__(self, *args):
            pass
        async def post(self, url, **kwargs):
            type(self).calls += 1
            if type(self).calls == 1:
                return MockResponse(503)
            return MockResponse(200)

    delays = []

    async def record_sleep(delay):
        delays.append(delay)

    monkeypatch.setattr("httpx.AsyncClient", MockClient)
    monkeypatch.setattr(
        "backend.app.services.qa_service.asyncio.sleep", record_sleep
    )

    provider = GeminiProvider(api_key="fake-test-key")
    assert asyncio.run(provider.generate_async("Test prompt")) == "Recovered async answer."
    assert MockClient.calls == 2
    assert len(delays) == 1
    assert 0.0 <= delays[0] <= 0.5


def test_gemini_provider_async_retry_exhaustion(monkeypatch):
    class ErrorResponse:
        status_code = 503
        text = "temporarily unavailable"
        headers = {}

    class MockClient:
        calls = 0

        def __init__(self, *args, **kwargs):
            pass
        async def __aenter__(self):
            return self
        async def __aexit__(self, *args):
            pass
        async def post(self, url, **kwargs):
            type(self).calls += 1
            return ErrorResponse()

    delays = []

    async def record_sleep(delay):
        delays.append(delay)

    monkeypatch.setattr("httpx.AsyncClient", MockClient)
    monkeypatch.setattr(
        "backend.app.services.qa_service.asyncio.sleep", record_sleep
    )

    provider = GeminiProvider(api_key="fake-test-key")
    with pytest.raises(LLMError, match=r"Gemini API error \(503\) after 3 attempts"):
        asyncio.run(provider.generate_async("Test prompt"))
    assert MockClient.calls == 3
    assert len(delays) == 2


# ---------------------------------------------------------------------------
# API Route Tests (FastAPI TestClient)
# ---------------------------------------------------------------------------

def test_api_qa_ask_success(populated_index, monkeypatch):
    # Dependency injection: patch get_default_vector_index & get_default_llm_provider
    mock_llm = MockLLMProvider(
        response_generator="The power dissipation is 23.4 mW [Paper: rng_paper.pdf, Page: 3]."
    )
    monkeypatch.setattr(
        "backend.app.services.qa_service.get_default_vector_index",
        lambda: populated_index
    )
    monkeypatch.setattr(
        "backend.app.services.qa_service.get_default_llm_provider",
        lambda: mock_llm
    )

    client = TestClient(app)
    response = client.post(
        "/qa/ask",
        json={"question": "What is the power dissipation?", "top_k": 3}
    )

    assert response.status_code == 200
    data = response.json()
    assert data["has_sufficient_evidence"] is True
    assert "23.4 mW" in data["answer"]
    assert len(data["citations"]) >= 1
    assert data["citations"][0]["page_number"] == 3
    assert data["diagnostics"] is None


def test_api_qa_ask_with_diagnostics_enabled(populated_index, monkeypatch):
    mock_llm = MockLLMProvider(
        response_generator="The power dissipation is 23.4 mW [Paper: rng_paper.pdf, Page: 3]."
    )
    monkeypatch.setattr(
        "backend.app.services.qa_service.get_default_vector_index",
        lambda: populated_index,
    )
    monkeypatch.setattr(
        "backend.app.services.qa_service.get_default_llm_provider",
        lambda: mock_llm,
    )

    client = TestClient(app)
    response = client.post(
        "/qa/ask",
        json={
            "question": "What is the power dissipation?",
            "paper_ids": ["paper_rng"],
            "top_k": 2,
            "include_diagnostics": True,
            "diagnostic_text_max_chars": 100,
        },
    )

    assert response.status_code == 200
    diag = response.json()["diagnostics"]
    assert diag is not None
    assert diag["query"] == "What is the power dissipation?"
    assert diag["paper_ids"] == ["paper_rng"]
    assert len(diag["retrieved_chunks"]) == 2
    first_chunk = diag["retrieved_chunks"][0]
    assert first_chunk["source_filename"] == "rng_paper.pdf"
    assert first_chunk["paper_id"] == "paper_rng"
    assert first_chunk["page_number"] == 3
    assert first_chunk["chunk_id"] == "chunk_p3"
    assert first_chunk["score"] == 0.95
    assert "23.4 mW" in first_chunk["text"]
    assert "23.4 mW" in diag["raw_llm_output"]


def test_api_qa_accepts_paper_ids(populated_index, monkeypatch):
    mock_llm = MockLLMProvider(
        response_generator="The power dissipation is 23.4 mW [Paper: rng_paper.pdf, Page: 3]."
    )
    monkeypatch.setattr(
        "backend.app.services.qa_service.get_default_vector_index",
        lambda: populated_index
    )
    monkeypatch.setattr(
        "backend.app.services.qa_service.get_default_llm_provider",
        lambda: mock_llm
    )

    client = TestClient(app)
    response = client.post(
        "/qa/ask",
        json={
            "question": "Compare the reported power dissipation.",
            "paper_ids": ["paper_rng", "another_paper"],
            "top_k": 3,
        },
    )

    assert response.status_code == 200
    data = response.json()
    assert data["has_sufficient_evidence"] is True
    assert data["retrieved_chunks_count"] > 0


def test_api_qa_empty_paper_ids_abstains(monkeypatch):
    mock_llm = MockLLMProvider(response_generator="I should not be called")
    monkeypatch.setattr(
        "backend.app.services.qa_service.get_default_llm_provider",
        lambda: mock_llm
    )

    client = TestClient(app)
    response = client.post(
        "/qa/ask",
        json={
            "question": "Compare the reported power dissipation.",
            "paper_ids": [],
            "top_k": 3,
            "include_diagnostics": True,
        },
    )

    assert response.status_code == 200
    data = response.json()
    assert data["has_sufficient_evidence"] is False
    assert data["answer"] == ABSTENTION_MESSAGE
    assert data["retrieved_chunks_count"] == 0
    assert data["abstention_reason"] == "No papers were selected for retrieval."
    assert data["diagnostics"]["retrieved_chunks"] == []


def test_api_qa_ask_validation_error():
    client = TestClient(app)
    # Question is too short (<3 chars)
    response = client.post("/qa/ask", json={"question": "a"})
    assert response.status_code == 422


def test_api_qa_ask_missing_api_key_error(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.delenv("GOOGLE_API_KEY", raising=False)

    client = TestClient(app)
    response = client.post(
        "/qa/ask",
        json={"question": "What is the power dissipation?"}
    )
    # When no key is configured, service returns 500 with configuration message
    assert response.status_code == 500
    assert "Gemini API key not found" in response.json()["detail"] or "No LLM API key configured" in response.json()["detail"]


def test_api_qa_rejects_invalid_byok_header():
    client = TestClient(app)
    response = client.post(
        "/qa/ask",
        headers={"X-Gemini-Api-Key": "too-short"},
        json={"question": "What is the power dissipation?"},
    )
    assert response.status_code == 400
    assert "Invalid Gemini API key" in response.json()["detail"]


def test_gemini_provider_sends_key_in_header_and_redacts_http_errors(monkeypatch):
    secret = "AIzaTestSecretKeyValue1234567890"
    captured = {}

    class ErrorResponse:
        status_code = 403
        text = f"Forbidden for key {secret}"
        headers = {}

    class MockClient:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            pass

        def post(self, url, **kwargs):
            captured["url"] = url
            captured["headers"] = kwargs.get("headers", {})
            captured["params"] = kwargs.get("params")
            return ErrorResponse()

    monkeypatch.setattr("httpx.Client", MockClient)

    provider = GeminiProvider(api_key=secret)
    with pytest.raises(LLMError) as exc_info:
        provider.generate("Test prompt")

    assert captured["params"] is None
    assert captured["headers"].get("x-goog-api-key") == secret
    assert secret not in captured["url"]
    assert secret not in str(exc_info.value)
    assert "[REDACTED]" in str(exc_info.value)


def test_is_overview_question_matches_data_sources_and_sample_sizes():
    from backend.app.services.qa_service import _is_overview_question

    assert _is_overview_question(
        "What are the three main data sources used in this paper, and what are their sample sizes?"
    )
    assert _is_overview_question("What are the main findings of this study?")
    assert not _is_overview_question("What was the average annual salary of the 637 surveyed scientists?")

