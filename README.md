# ResearchLens AI

**ResearchLens AI** is a verifiable research assistant for scientific papers. It combines a FastAPI RAG backend with a clean Next.js frontend to ingest academic PDFs, extract page-numbered text or Markdown, answer questions with strict provenance tracking, and compare multiple studies side by side.

---

## Features

### Backend (FastAPI + RAG)
- **Flexible PDF Ingestion**: Supports `parser=text`, `parser=hybrid` (fast plain text for prose, Markdown via `pymupdf4llm` on pages with tables), and `parser=markdown`, with `write_images=False` and `use_ocr=False` for speed and zero OCR noise.
- **Academic Domain Cleaning**: Strips IEEE Xplore watermarks/footers, trims trailing `References` headings safely in the second half of a paper, and protects scientific abbreviations (`Fig.`, `Eq.`, `Table`, Roman numerals).
- **Three Chunking Strategies**:
  - `fixed`: Sliding character window.
  - `recursive`: Hierarchical paragraph/line/sentence splitting.
  - `semantic`: Embedding-based sentence similarity clustering using `sentence-transformers/all-MiniLM-L6-v2` and `pysbd`.
- **Optimized Vector Retrieval**:
  - Thread-safe `InMemoryVectorIndex` with atomic updates and L2-normalized cosine similarity.
  - Batched embedding inference (`batch_size=64`) and per-instance LRU query embedding cache.
  - SHA-256 upload deduplication cache and optional lightweight upload response (`?include_content=false`).
  - Single-paper, multi-paper (`paper_ids`), and cross-paper search.
- **Grounded Q&A & Multi-Paper Comparison**:
  - `POST /qa/ask`: Strict grounding with exact filename/page citation verification (no fabricated fallback citations), smart page-1 inclusion for overview/summary questions, and abstention detection that preserves valid partial answers.
  - `POST /qa/compare`: Balanced per-paper retrieval across six structured fields (`methodology`, `dataset`, `sample_size`, `evaluation_metrics`, `reported_results`, `limitations`) with verbatim provenance checks and optional accepted/rejected audit diagnostics.
  - Secure Gemini BYOK support via the `X-Gemini-Api-Key` header (forwarded to Google via `x-goog-api-key`, never in URLs, redacted from logs and HTTP errors).

### Frontend (Next.js 15 + Tailwind CSS v4)
- **Editorial Landing Page (`/`)**: Arcadia-inspired airy white layout with custom watercolor scientific spot illustrations, mobile navigation drawer, ideation overview, interactive 5-step pipeline flow, live query preview, and benchmark charts.
- **Research Lab Dashboard (`/dashboard`)**:
  - Drag-and-drop PDF uploader (plus inline quick-upload bar on mobile) with `Text / Hybrid / Markdown` parser mode and chunking settings.
  - Grounded Q&A workspace with formatted answers (bullets, bold, inline math chips, inline `P.X` citation pills), starter prompt chips, copy button, and expandable Retrieval Trace.
  - Side-by-side 6-field Compare Matrix with expandable Provenance Audit Log.
  - Memory-only Gemini API key modal (never stored in `localStorage` or cookies).

---

## Project Structure

```text
ResearchLens-AI/
├── backend/
│   ├── app/
│   │   ├── main.py                     # FastAPI entrypoint & CORS config
│   │   ├── routes/
│   │   │   ├── papers.py               # POST /papers/upload (SHA-256 cache, parser modes)
│   │   │   └── qa.py                   # POST /qa/ask & POST /qa/compare (BYOK header)
│   │   ├── schemas/
│   │   │   └── qa.py                   # Request, response & diagnostic schemas
│   │   └── services/
│   │       ├── chunking.py             # Fixed, recursive & semantic chunking
│   │       ├── pdf_service.py          # PyMuPDF text, hybrid & Markdown extraction
│   │       ├── retrieval.py            # Thread-safe cached InMemoryVectorIndex
│   │       └── qa_service.py           # Gemini provider, grounding & claim verification
│   └── tests/
│       ├── conftest.py                 # Offline HuggingFace test config
│       ├── test_chunking.py            # Chunking & cleaning tests
│       ├── test_comparison.py          # Structured comparison & provenance tests
│       ├── test_papers.py              # Upload, caching & lightweight payload tests
│       ├── test_qa.py                  # Grounding, citations, abstention & BYOK tests
│       └── test_retrieval.py           # Vector search & filtering tests
├── frontend/
│   ├── public/images/                  # Custom watercolor spot illustrations
│   └── src/
│       ├── app/
│       │   ├── page.tsx                # Landing page (/)
│       │   ├── dashboard/page.tsx      # Research Lab (/dashboard)
│       │   ├── icon.svg                # Adaptive transparent favicon
│       │   ├── layout.tsx              # Fonts & metadata
│       │   └── globals.css             # Theme tokens & utilities
│       ├── components/                 # Navbar, PaperLibrary, AskPanel, ComparePanel, FormattedAnswer, ApiKeyModal, Reveal
│       └── lib/                        # API client & TypeScript types
├── data/
│   └── benchmark_papers/               # Evaluation PDFs (e.g., rng_paper.pdf)
├── evaluation/
│   ├── data/ground_truth.json          # Benchmark questions & facts
│   ├── reports/                        # Saved JSON evaluation reports
│   ├── eval_chunking.py                # Chunking scorecard
│   ├── eval_retrieval.py               # Retrieval Hit@K & MRR evaluation
│   └── eval_generation.py              # End-to-end generation quality evaluation
├── pytest.ini                          # Sets pythonpath = . and test discovery
├── requirements.txt
└── README.md
```

---

## Getting Started

### 1. Backend Setup

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
```

Create a `.env` file in the project root (optional if you enter your key inside the dashboard UI):

```env
GEMINI_API_KEY=your-gemini-api-key
# Optional overrides:
# GEMINI_MODEL=gemini-3.5-flash-lite
# GEMINI_MAX_OUTPUT_TOKENS=4096
# CORS_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
```

Start the FastAPI server:

```powershell
uvicorn backend.app.main:app --reload
```

Interactive OpenAPI docs: `http://127.0.0.1:8000/docs`

### 2. Frontend Setup

In a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000` (landing page) or `http://localhost:3000/dashboard` (Research Lab).
To point the frontend at a different backend URL, create `frontend/.env.local` using `frontend/.env.local.example`.

---

## API Endpoints

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/` | Service welcome status |
| `GET` | `/health` | Health check |
| `POST` | `/papers/upload` | Upload PDF (`strategy`, `chunk_size`, `overlap`, `parser=text\|hybrid\|markdown`, `include_content=true\|false`) |
| `POST` | `/qa/ask` | Grounded Q&A with verified citations (optional `X-Gemini-Api-Key` header) |
| `POST` | `/qa/compare` | Structured 6-field multi-paper comparison (optional `X-Gemini-Api-Key` header) |

---

## Testing

`pytest.ini` configures `pythonpath = .`, so no manual `PYTHONPATH` prefix is required:

```powershell
pytest -v
```

Latest verified test suite: **76 passed**.

To verify the production frontend build:

```powershell
cd frontend
npm run build
```

---

## RAG Evaluation

```powershell
# Chunking benchmark (Fact Retention %, Boundary Coherence, Size Distribution)
python evaluation/eval_chunking.py --pdf data/benchmark_papers/rng_paper.pdf

# Retrieval benchmark (Hit Rate@1/@3/@5 & MRR)
python evaluation/eval_retrieval.py --pdf data/benchmark_papers/rng_paper.pdf

# End-to-end generation quality (uses GEMINI_API_KEY if set, otherwise MockLLMProvider)
python evaluation/eval_generation.py
```

Reports are saved to `evaluation/reports/`.

---

## Author

Built by **Shloka Loni**.
