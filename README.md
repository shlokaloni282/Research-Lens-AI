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

### Demonstrated Grounding Behavior
- Single-paper and multi-paper questions return page-numbered citations.
- Unsupported questions produce an explicit abstention instead of fabricating an answer.
- Comparison matrices distinguish verified claims from missing evidence.
- The provenance audit reports accepted and rejected claims, including incomplete or non-verbatim claims.
- Retrieval trace is available with retrieved chunks and relevance scores.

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

### Manual end-to-end validation

The following scenario was validated with a two-PDF research corpus:

1. Upload `AI-in-Science.pdf` and `rng_paper.pdf`.
2. Confirm both papers are indexed and selected.
3. Ask a single-paper grounded question such as:
   - "What neural-network architecture does the RNG paper use?"
4. Confirm the system abstains because that architecture is not present in the retrieved evidence.
5. Ask questions about the RNG design, 100 MHz clock, `n=8`, FIPS 140-1 tests, and 20,000-bit post-layout simulation results.
6. Ask for the AI-in-Science data sources and survey sample.
7. Build the two-paper comparison matrix.
8. Expand the provenance audit and confirm that accepted claims contain complete, verbatim source excerpts and rejected claims are identified.

Example verified AI-in-Science findings include a survey of 637 active scientists in the UK and US and approximately 15 million interactions in the Google ATLAS 1.0 data source. Example verified RNG findings include a 100 MHz design, `n=8`, 20,000 generated bits, and passed Monobit and Long Runs tests.

These are retrieval and grounding checks on supplied benchmark PDFs, not a guarantee that every question or every paper field will return evidence.

## Deployment

### Backend on Render

1. Push the repository to GitHub.
2. Create a Render **Web Service** from the repository.
3. Use:

```text
Build command: pip install -r requirements.txt
Start command: uvicorn backend.app.main:app --host 0.0.0.0 --port $PORT
Health check: /health
```

Configure `CORS_ORIGINS` with the deployed frontend URL:

```text
CORS_ORIGINS=https://your-project.vercel.app
GEMINI_API_KEY=your-gemini-api-key
```

`GEMINI_API_KEY` is optional when users enter a key in the dashboard. The frontend can instead send the key through the `X-Gemini-Api-Key` request header.

### Frontend on Vercel

1. Import the repository as a Next.js project.
2. Set the root directory to `frontend`.
3. Set:

```text
NEXT_PUBLIC_API_URL=https://your-render-backend.onrender.com
```

4. Deploy and open `/dashboard`.

### Deployment Caveat

The backend currently uses an in-memory vector index. Uploaded papers and embeddings remain available only while the backend process is running. Re-uploading papers is required after a Render restart or cold start. A persistent vector store and object storage are required for production-scale session durability.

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
