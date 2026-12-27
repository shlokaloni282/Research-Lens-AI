import json

import httpx
from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.services.qa_service import NOT_REPORTED_MESSAGE


class StaticComparisonIndex:
    def __init__(self, chunks):
        self.chunks = chunks
        self.search_arguments = None

    def search(self, query, top_k=5, paper_id=None, source_filename=None, paper_ids=None):
        self.search_arguments = {
            "query": query,
            "top_k": top_k,
            "paper_id": paper_id,
            "source_filename": source_filename,
            "paper_ids": paper_ids,
        }
        selected_ids = set(paper_ids) if paper_ids is not None else None
        results = [
            dict(chunk, score=0.9)
            for chunk in self.chunks
            if selected_ids is None or chunk.get("paper_id") in selected_ids
        ]
        return results[:top_k]


def _claim(text, filename, page, chunk_id):
    return {
        "claim": text,
        "source_filename": filename,
        "page_number": page,
        "chunk_id": chunk_id,
    }


def test_compare_endpoint_uses_gemini_and_verifies_structured_claims(monkeypatch):
    chunks = [
        {
            "paper_id": "paper_a",
            "source_filename": "study_a.pdf",
            "page_number": 2,
            "chunk_id": "a2",
            "text": "The study used a randomized controlled trial. Accuracy was 91%.",
        },
        {
            "paper_id": "paper_b",
            "source_filename": "study_b.pdf",
            "page_number": 5,
            "chunk_id": "b5",
            "text": "The dataset contained 2,000 patient records. The F1 score was 0.88.",
        },
        {
            "paper_id": "unselected_paper",
            "source_filename": "other.pdf",
            "page_number": 1,
            "chunk_id": "other1",
            "text": "Unselected evidence must not enter the comparison.",
        },
    ]
    index = StaticComparisonIndex(chunks)
    monkeypatch.setattr(
        "backend.app.services.qa_service.get_default_vector_index",
        lambda: index,
    )
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.delenv("GOOGLE_API_KEY", raising=False)

    generated_json = {
        "papers": [
            {
                "paper_id": "paper_a",
                "methodology": [_claim("randomized controlled trial", "study_a.pdf", 2, "a2")],
                "dataset": [],
                "sample_size": [
                    _claim("The sample included 50,000 participants.", "study_a.pdf", 2, "a2")
                ],
                "evaluation_metrics": [],
                "reported_results": [_claim("Accuracy was 91%.", "study_a.pdf", 2, "a2")],
                "limitations": [
                    _claim("Accuracy was 91%.", "study_a.pdf", 2, "invented-chunk-id")
                ],
            },
            {
                "paper_id": "paper_b",
                "methodology": [],
                "dataset": [_claim("2,000 patient records", "study_b.pdf", 5, "b5")],
                "sample_size": [],
                "evaluation_metrics": [_claim("The F1 score was 0.88.", "study_b.pdf", 5, "b5")],
                "reported_results": [],
                "limitations": [],
            },
        ]
    }

    class MockGeminiResponse:
        status_code = 200

        def json(self):
            return {
                "candidates": [
                    {"content": {"parts": [{"text": json.dumps(generated_json)}]}}
                ]
            }

    class MockAsyncClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            pass

        async def post(self, url, **kwargs):
            assert "generativelanguage.googleapis.com" in url
            assert "unselected_paper" not in kwargs["json"]["contents"][0]["parts"][0]["text"]
            return MockGeminiResponse()

    monkeypatch.setattr("httpx.AsyncClient", MockAsyncClient)

    client = TestClient(app)
    response = client.post(
        "/qa/compare",
        json={
            "question": "Compare the studies' methods and reported performance.",
            "paper_ids": ["paper_a", "paper_b", "paper_without_retrieved_evidence"],
        },
    )

    assert response.status_code == 200
    data = response.json()
    assert index.search_arguments["paper_ids"] == [
        "paper_a",
        "paper_b",
        "paper_without_retrieved_evidence",
    ]
    assert [paper["paper_id"] for paper in data["papers"]] == [
        "paper_a",
        "paper_b",
        "paper_without_retrieved_evidence",
    ]

    paper_a = data["papers"][0]
    assert paper_a["methodology"]["claims"][0] == _claim(
        "randomized controlled trial", "study_a.pdf", 2, "a2"
    )
    assert paper_a["sample_size"]["claims"] == []
    assert paper_a["sample_size"]["not_reported"] == NOT_REPORTED_MESSAGE
    assert paper_a["reported_results"]["claims"][0]["source_filename"] == "study_a.pdf"
    assert paper_a["limitations"]["claims"] == []
    assert paper_a["limitations"]["not_reported"] == NOT_REPORTED_MESSAGE

    paper_b = data["papers"][1]
    assert paper_b["dataset"]["claims"][0]["chunk_id"] == "b5"
    assert paper_b["evaluation_metrics"]["claims"][0]["page_number"] == 5

    missing_paper = data["papers"][2]
    assert all(
        missing_paper[field]["not_reported"] == NOT_REPORTED_MESSAGE
        for field in (
            "methodology",
            "dataset",
            "sample_size",
            "evaluation_metrics",
            "reported_results",
            "limitations",
        )
    )


def test_compare_requires_at_least_one_paper_id():
    response = TestClient(app).post(
        "/qa/compare",
        json={"question": "Compare results", "paper_ids": []},
    )

    assert response.status_code == 422


def test_compare_logs_transport_exception_and_cause_without_api_key(monkeypatch, caplog):
    api_key = "test-key-not-for-logs"
    monkeypatch.setenv("GEMINI_API_KEY", api_key)
    monkeypatch.delenv("GOOGLE_API_KEY", raising=False)
    monkeypatch.setattr(
        "backend.app.services.qa_service.get_default_vector_index",
        lambda: StaticComparisonIndex(
            [
                {
                    "paper_id": "paper_a",
                    "source_filename": "study_a.pdf",
                    "page_number": 2,
                    "chunk_id": "a2",
                    "text": "The study used a randomized controlled trial.",
                }
            ]
        ),
    )

    class FailingAsyncClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            pass

        async def post(self, url, **kwargs):
            try:
                raise OSError(f"network unavailable for {api_key}")
            except OSError as cause:
                raise httpx.ConnectError("") from cause

    monkeypatch.setattr("httpx.AsyncClient", FailingAsyncClient)

    response = TestClient(app).post(
        "/qa/compare",
        json={"question": "Compare the methods used.", "paper_ids": ["paper_a"]},
    )

    assert response.status_code == 502
    assert "httpx.ConnectError: <empty message>" in caplog.text
    assert "builtins.OSError: network unavailable for [REDACTED]" in caplog.text
    assert api_key not in caplog.text
    assert api_key not in response.text


def test_compare_rejects_incomplete_misclassified_and_unsupported_claims(monkeypatch):
    chunks = [
        {
            "paper_id": "paper_a",
            "source_filename": "rng_paper.pdf",
            "page_number": 4,
            "chunk_id": "a4",
            "text": (
                "The design was realized using a 40-nm CMOS process and evaluated with "
                "the Monobit Test. The Monobit Test is passed if 9,654 < X < 10,346 in a "
                "20,000 bit stream. Power dissipation was 23.4 mW at 100 MHz."
            ),
        },
        {
            "paper_id": "paper_a",
            "source_filename": "rng_paper.pdf",
            "page_number": 4,
            "chunk_id": "a4_cut",
            "text": "The architecture was implemented using a",
        },
    ]
    monkeypatch.setattr(
        "backend.app.services.qa_service.get_default_vector_index",
        lambda: StaticComparisonIndex(chunks),
    )
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.delenv("GOOGLE_API_KEY", raising=False)

    generated_json = {
        "papers": [
            {
                "paper_id": "paper_a",
                # Unrepairable incomplete fragment from a cut-off chunk
                "methodology": [
                    _claim(
                        "The architecture was implemented using a",
                        "rng_paper.pdf",
                        4,
                        "a4_cut",
                    ),
                    # Complete valid statement
                    _claim(
                        "The design was realized using a 40-nm CMOS process",
                        "rng_paper.pdf",
                        4,
                        "a4",
                    ),
                ],
                # Unsupported / fabricated dataset not in chunk
                "dataset": [
                    _claim("Evaluated on the ImageNet-1K benchmark.", "rng_paper.pdf", 4, "a4")
                ],
                # Non-numeric weak text in sample_size (rejected)
                "sample_size": [
                    _claim("evaluated with the Monobit Test.", "rng_paper.pdf", 4, "a4")
                ],
                # Metric qualification properly placed in evaluation_metrics
                "evaluation_metrics": [
                    _claim(
                        "The Monobit Test is passed if 9,654 < X < 10,346 in a 20,000 bit stream.",
                        "rng_paper.pdf",
                        4,
                        "a4",
                    )
                ],
                # Metric qualification misclassified as reported_results (rejected) + real result (kept)
                "reported_results": [
                    _claim(
                        "The Monobit Test is passed if 9,654 < X < 10,346 in a 20,000 bit stream.",
                        "rng_paper.pdf",
                        4,
                        "a4",
                    ),
                    _claim(
                        "Power dissipation was 23.4 mW at 100 MHz.",
                        "rng_paper.pdf",
                        4,
                        "a4",
                    ),
                ],
                # Missing information -> empty -> not_reported
                "limitations": [],
            }
        ]
    }

    class MockGeminiResponse:
        status_code = 200

        def json(self):
            return {
                "candidates": [
                    {"content": {"parts": [{"text": json.dumps(generated_json)}]}}
                ]
            }

    class MockAsyncClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            pass

        async def post(self, url, **kwargs):
            prompt_text = kwargs["json"]["contents"][0]["parts"][0]["text"]
            assert "complete, self-contained verbatim sentence" in prompt_text
            assert "NEVER classify metric definitions" in prompt_text
            return MockGeminiResponse()

    monkeypatch.setattr("httpx.AsyncClient", MockAsyncClient)

    response = TestClient(app).post(
        "/qa/compare",
        json={
            "question": "Compare the design, metrics, and results.",
            "paper_ids": ["paper_a"],
        },
    )

    assert response.status_code == 200
    paper = response.json()["papers"][0]

    # Incomplete fragment dropped, complete statement preserved with exact provenance
    assert paper["methodology"]["claims"] == [
        _claim("The design was realized using a 40-nm CMOS process", "rng_paper.pdf", 4, "a4")
    ]
    # Unsupported dataset and non-numeric sample_size dropped -> not_reported
    assert paper["dataset"]["claims"] == []
    assert paper["dataset"]["not_reported"] == NOT_REPORTED_MESSAGE
    assert paper["sample_size"]["claims"] == []
    assert paper["sample_size"]["not_reported"] == NOT_REPORTED_MESSAGE
    # Metric qualification kept in evaluation_metrics, rejected from reported_results
    assert len(paper["evaluation_metrics"]["claims"]) == 1
    assert paper["reported_results"]["claims"] == [
        _claim("Power dissipation was 23.4 mW at 100 MHz.", "rng_paper.pdf", 4, "a4")
    ]
    # Missing limitations -> not_reported
    assert paper["limitations"]["claims"] == []
    assert paper["limitations"]["not_reported"] == NOT_REPORTED_MESSAGE


def test_upload_two_papers_and_compare_end_to_end(monkeypatch):
    """
    End-to-end regression test:
    Upload Paper A and Paper B via /papers/upload -> verify both paper_ids are
    indexed in the real default InMemoryVectorIndex -> call /qa/compare and
    verify retrieved_chunks_count > 0 and grounded claims for both papers.
    """
    import fitz
    from backend.app.services.retrieval import get_default_vector_index

    index = get_default_vector_index()
    index.clear()
    try:
        def _make_pdf(text: str) -> bytes:
            doc = fitz.open()
            page = doc.new_page()
            page.insert_text((72, 72), text)
            data = doc.tobytes()
            doc.close()
            return data

        pdf_a = _make_pdf(
            "Paper A used a convolutional neural network for classification. "
            "Accuracy was 92.5% on the CIFAR-10 dataset."
        )
        pdf_b = _make_pdf(
            "Paper B used a transformer architecture for classification. "
            "F1 score was 0.89 on the ImageNet dataset."
        )

        client = TestClient(app)
        res_a = client.post(
            "/papers/upload?strategy=fixed",
            files={"file": ("paper_a.pdf", pdf_a, "application/pdf")},
        )
        res_b = client.post(
            "/papers/upload?strategy=fixed",
            files={"file": ("paper_b.pdf", pdf_b, "application/pdf")},
        )
        assert res_a.status_code == 200
        assert res_b.status_code == 200

        paper_id_a = res_a.json()["paper_id"]
        paper_id_b = res_b.json()["paper_id"]
        chunk_id_a = res_a.json()["chunks"][0]["chunk_id"]
        chunk_id_b = res_b.json()["chunks"][0]["chunk_id"]

        assert paper_id_a in index.get_paper_ids()
        assert paper_id_b in index.get_paper_ids()

        monkeypatch.setenv("GEMINI_API_KEY", "test-key")
        monkeypatch.delenv("GOOGLE_API_KEY", raising=False)

        generated_json = {
            "papers": [
                {
                    "paper_id": paper_id_a,
                    "methodology": [
                        _claim(
                            "Paper A used a convolutional neural network for classification.",
                            "paper_a.pdf",
                            1,
                            chunk_id_a,
                        )
                    ],
                    "dataset": [
                        _claim(
                            "Accuracy was 92.5% on the CIFAR-10 dataset.",
                            "paper_a.pdf",
                            1,
                            chunk_id_a,
                        )
                    ],
                    "sample_size": [],
                    "evaluation_metrics": [],
                    "reported_results": [
                        _claim(
                            "Accuracy was 92.5% on the CIFAR-10 dataset.",
                            "paper_a.pdf",
                            1,
                            chunk_id_a,
                        )
                    ],
                    "limitations": [],
                },
                {
                    "paper_id": paper_id_b,
                    "methodology": [
                        _claim(
                            "Paper B used a transformer architecture for classification.",
                            "paper_b.pdf",
                            1,
                            chunk_id_b,
                        )
                    ],
                    "dataset": [
                        _claim(
                            "F1 score was 0.89 on the ImageNet dataset.",
                            "paper_b.pdf",
                            1,
                            chunk_id_b,
                        )
                    ],
                    "sample_size": [],
                    "evaluation_metrics": [],
                    "reported_results": [
                        _claim(
                            "F1 score was 0.89 on the ImageNet dataset.",
                            "paper_b.pdf",
                            1,
                            chunk_id_b,
                        )
                    ],
                    "limitations": [],
                },
            ]
        }

        class MockGeminiResponse:
            status_code = 200

            def json(self):
                return {
                    "candidates": [
                        {"content": {"parts": [{"text": json.dumps(generated_json)}]}}
                    ]
                }

        class MockAsyncClient:
            def __init__(self, *args, **kwargs):
                pass

            async def __aenter__(self):
                return self

            async def __aexit__(self, *args):
                pass

            async def post(self, url, **kwargs):
                return MockGeminiResponse()

        monkeypatch.setattr("httpx.AsyncClient", MockAsyncClient)

        compare_res = client.post(
            "/qa/compare",
            json={
                "question": "Compare the methodology, dataset, and results of both papers.",
                "paper_ids": [paper_id_a, paper_id_b],
                "top_k": 20,
            },
        )
        assert compare_res.status_code == 200
        data = compare_res.json()
        assert data["diagnostics"] is None
        assert data["retrieved_chunks_count"] == 2
        assert [p["paper_id"] for p in data["papers"]] == [paper_id_a, paper_id_b]
        assert data["papers"][0]["methodology"]["claims"][0]["source_filename"] == "paper_a.pdf"
        assert data["papers"][1]["methodology"]["claims"][0]["source_filename"] == "paper_b.pdf"
    finally:
        index.clear()


def test_compare_with_diagnostics_reports_chunks_raw_output_and_rejection_reasons(monkeypatch):
    long_text = (
        "The design was realized using a 40-nm CMOS process and evaluated with the Monobit Test. "
        "The Monobit Test is passed if 9,654 < X < 10,346 in a 20,000 bit stream. "
        "Power dissipation was 23.4 mW at 100 MHz. " + ("Extra detail. " * 20)
    )
    chunks = [
        {
            "paper_id": "paper_a",
            "source_filename": "rng_paper.pdf",
            "page_number": 4,
            "chunk_id": "a4",
            "text": long_text,
        },
        {
            "paper_id": "paper_a",
            "source_filename": "rng_paper.pdf",
            "page_number": 4,
            "chunk_id": "a4_cut",
            "text": "The architecture was implemented using a",
        },
    ]
    monkeypatch.setattr(
        "backend.app.services.qa_service.get_default_vector_index",
        lambda: StaticComparisonIndex(chunks),
    )
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.delenv("GOOGLE_API_KEY", raising=False)

    generated_json = {
        "papers": [
            {
                "paper_id": "paper_a",
                "methodology": [
                    _claim("The design was realized using a 40-nm CMOS process", "rng_paper.pdf", 4, "a4"),
                    _claim("The design was realized using a 40-nm CMOS process", "rng_paper.pdf", 4, "a4"),
                    _claim("The architecture was implemented using a", "rng_paper.pdf", 4, "a4_cut"),
                ],
                "dataset": [
                    _claim("Evaluated on the ImageNet-1K benchmark.", "rng_paper.pdf", 4, "a4")
                ],
                "sample_size": [
                    _claim("evaluated with the Monobit Test.", "rng_paper.pdf", 4, "a4")
                ],
                "evaluation_metrics": [],
                "reported_results": [
                    _claim(
                        "The Monobit Test is passed if 9,654 < X < 10,346 in a 20,000 bit stream.",
                        "rng_paper.pdf",
                        4,
                        "a4",
                    ),
                    _claim("Power dissipation was 23.4 mW at 100 MHz.", "rng_paper.pdf", 4, "wrong-id"),
                ],
                "limitations": [],
            }
        ]
    }

    class MockGeminiResponse:
        status_code = 200

        def json(self):
            return {
                "candidates": [
                    {"content": {"parts": [{"text": json.dumps(generated_json)}]}}
                ]
            }

    class MockAsyncClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            pass

        async def post(self, url, **kwargs):
            return MockGeminiResponse()

    monkeypatch.setattr("httpx.AsyncClient", MockAsyncClient)

    response = TestClient(app).post(
        "/qa/compare",
        json={
            "question": "Compare methodology and results.",
            "paper_ids": ["paper_a"],
            "top_k": 5,
            "include_diagnostics": True,
            "diagnostic_text_max_chars": 150,
        },
    )

    assert response.status_code == 200
    diag = response.json()["diagnostics"]
    assert diag is not None
    assert diag["query"] == "Compare methodology and results."
    assert diag["paper_ids"] == ["paper_a"]
    assert diag["retrieved_chunks"][0]["chunk_id"] == "a4"
    assert diag["retrieved_chunks"][0]["score"] == 0.9
    assert diag["retrieved_chunks"][0]["text_truncated"] is True
    assert diag["retrieved_chunks"][0]["text"].endswith("...")
    assert diag["raw_llm_output"] == generated_json

    assert len(diag["accepted_claims"]) == 1
    assert diag["accepted_claims"][0]["field"] == "methodology"

    reasons = [item["reason"] for item in diag["rejected_claims"]]
    assert len(reasons) == 6
    assert any("Duplicate claim" in r for r in reasons)
    assert any("Incomplete claim" in r for r in reasons)
    assert any("Unsupported claim" in r for r in reasons)
    assert any("sample_size" in r for r in reasons)
    assert any("reported_results" in r for r in reasons)
    assert any("Provenance mismatch" in r for r in reasons)


def test_compare_per_paper_retrieval_allocation_prevents_single_paper_dominance(monkeypatch):
    class SkewedScoreIndex:
        def __init__(self):
            self.chunks = [
                {
                    "paper_id": "paper_a",
                    "source_filename": "ai_paper.pdf",
                    "page_number": i + 1,
                    "chunk_id": f"a{i + 1}",
                    "text": f"Paper A discusses machine learning and NLP methods on page {i + 1}.",
                    "score": 0.55 - (i * 0.01),
                }
                for i in range(4)
            ] + [
                {
                    "paper_id": "paper_b",
                    "source_filename": "ai_science.pdf",
                    "page_number": i + 1,
                    "chunk_id": f"b{i + 1}",
                    "text": f"Paper B analyzes AI models in science on page {i + 1}.",
                    "score": 0.95 - (i * 0.01),
                }
                for i in range(10)
            ]

        def search(self, query, top_k=5, paper_id=None, source_filename=None, paper_ids=None):
            selected = set(paper_ids) if paper_ids is not None else None
            filtered = [
                dict(c) for c in self.chunks if selected is None or c["paper_id"] in selected
            ]
            filtered.sort(key=lambda c: c["score"], reverse=True)
            return filtered[:top_k]

    monkeypatch.setattr(
        "backend.app.services.qa_service.get_default_vector_index",
        lambda: SkewedScoreIndex(),
    )
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.delenv("GOOGLE_API_KEY", raising=False)

    generated_json = {
        "papers": [
            {
                "paper_id": "paper_a",
                "methodology": [
                    _claim(
                        "Paper A discusses machine learning and NLP methods on page 1.",
                        "ai_paper.pdf",
                        1,
                        "a1",
                    )
                ],
                "dataset": [],
                "sample_size": [],
                "evaluation_metrics": [],
                "reported_results": [],
                "limitations": [],
            },
            {
                "paper_id": "paper_b",
                "methodology": [
                    _claim(
                        "Paper B analyzes AI models in science on page 1.",
                        "ai_science.pdf",
                        1,
                        "b1",
                    )
                ],
                "dataset": [],
                "sample_size": [],
                "evaluation_metrics": [],
                "reported_results": [],
                "limitations": [],
            },
        ]
    }

    class MockGeminiResponse:
        status_code = 200

        def json(self):
            return {
                "candidates": [
                    {"content": {"parts": [{"text": json.dumps(generated_json)}]}}
                ]
            }

    class MockAsyncClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            pass

        async def post(self, url, **kwargs):
            return MockGeminiResponse()

    monkeypatch.setattr("httpx.AsyncClient", MockAsyncClient)

    response = TestClient(app).post(
        "/qa/compare",
        json={
            "question": "Compare methods across both papers.",
            "paper_ids": ["paper_a", "paper_b"],
            "top_k": 6,
            "include_diagnostics": True,
        },
    )

    assert response.status_code == 200
    data = response.json()
    assert data["retrieved_chunks_count"] == 6
    retrieved = data["diagnostics"]["retrieved_chunks"]
    paper_a_count = sum(1 for c in retrieved if c["paper_id"] == "paper_a")
    paper_b_count = sum(1 for c in retrieved if c["paper_id"] == "paper_b")
    assert paper_a_count == 3
    assert paper_b_count == 3


def test_compare_repairs_comma_ended_claim_and_distinguishes_survey_sample_from_model_inventory(
    monkeypatch,
):
    chunks = [
        {
            "paper_id": "paper_b",
            "source_filename": "AI-in-Science.pdf",
            "page_number": 23,
            "chunk_id": "b23",
            "text": (
                "In our survey, almost 47% of surveyed researchers use AI daily, "
                "while another 25% use it weekly."
            ),
        },
        {
            "paper_id": "paper_b",
            "source_filename": "AI-in-Science.pdf",
            "page_number": 24,
            "chunk_id": "b24",
            "text": "The survey sample includes 637 active researchers in the US and UK.",
        },
        {
            "paper_id": "paper_b",
            "source_filename": "AI-in-Science.pdf",
            "page_number": 41,
            "chunk_id": "b41",
            "text": "We compile an inventory of 2,690 specialized AI models across disciplines.",
        },
    ]
    monkeypatch.setattr(
        "backend.app.services.qa_service.get_default_vector_index",
        lambda: StaticComparisonIndex(chunks),
    )
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.delenv("GOOGLE_API_KEY", raising=False)

    generated_json = {
        "papers": [
            {
                "paper_id": "paper_b",
                "methodology": [],
                "dataset": [
                    _claim(
                        "We compile an inventory of 2,690 specialized AI models across disciplines.",
                        "AI-in-Science.pdf",
                        41,
                        "b41",
                    )
                ],
                "sample_size": [
                    _claim(
                        "The survey sample includes 637 active researchers in the US and UK.",
                        "AI-in-Science.pdf",
                        24,
                        "b24",
                    ),
                    _claim(
                        "We compile an inventory of 2,690 specialized AI models across disciplines.",
                        "AI-in-Science.pdf",
                        41,
                        "b41",
                    ),
                ],
                "evaluation_metrics": [],
                "reported_results": [
                    _claim(
                        "almost 47% of surveyed researchers use AI daily,",
                        "AI-in-Science.pdf",
                        23,
                        "b23",
                    )
                ],
                "limitations": [],
            }
        ]
    }

    class MockGeminiResponse:
        status_code = 200

        def json(self):
            return {
                "candidates": [
                    {"content": {"parts": [{"text": json.dumps(generated_json)}]}}
                ]
            }

    class MockAsyncClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            pass

        async def post(self, url, **kwargs):
            return MockGeminiResponse()

    monkeypatch.setattr("httpx.AsyncClient", MockAsyncClient)

    response = TestClient(app).post(
        "/qa/compare",
        json={
            "question": "What are the sample size, datasets, and reported results?",
            "paper_ids": ["paper_b"],
            "include_diagnostics": True,
        },
    )

    assert response.status_code == 200
    data = response.json()
    paper = data["papers"][0]

    # Comma-ended 47% finding repaired to full verbatim sentence from chunk b23
    assert paper["reported_results"]["claims"] == [
        _claim(
            "In our survey, almost 47% of surveyed researchers use AI daily, while another 25% use it weekly.",
            "AI-in-Science.pdf",
            23,
            "b23",
        )
    ]
    # 637 researchers kept in sample_size; 2,690 specialized AI models rejected from sample_size
    assert paper["sample_size"]["claims"] == [
        _claim(
            "The survey sample includes 637 active researchers in the US and UK.",
            "AI-in-Science.pdf",
            24,
            "b24",
        )
    ]
    rejected_reasons = [r["reason"] for r in data["diagnostics"]["rejected_claims"]]
    assert any("model inventory count" in reason for reason in rejected_reasons)


def test_provenance_normalizes_leading_bullets_and_punctuation_spacing():
    from backend.app.schemas.qa import ComparisonClaim
    from backend.app.services.qa_service import _provenance_rejection_reason

    chunks = [
        {
            "paper_id": "rng",
            "source_filename": "rng_paper.pdf",
            "page_number": 4,
            "chunk_id": "c4",
            "text": "Monobit Test: Count the number of ones in the 20,000 bit stream.",
        }
    ]
    claim = ComparisonClaim(
        **_claim(
            "• Monobit Test : Count the number of ones in the 20,000 bit stream.",
            "rng_paper.pdf",
            4,
            "c4",
        )
    )
    assert _provenance_rejection_reason(claim, "rng", chunks) is None





