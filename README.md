# ResearchLens AI

**Deployed – Live Demo Available**

> A verifiable research assistant that combines retrieval-augmented generation (RAG), page-level grounding, and multi-paper comparison for scientific PDFs.

[Live Demo](https://research-lens-ai-alpha.vercel.app) · [GitHub Repository](https://github.com/shlokaloni282/Research-Lens-AI)

**ResearchLens AI** is a full-stack application for ingesting academic PDFs, answering research questions with verified citations, and comparing findings across multiple papers. It uses FastAPI and an in-memory vector index on the backend and a Next.js dashboard on the frontend.

![ResearchLens AI – Live Deployment](docs/images/researchlens-deployed.png)

---

## Features

### PDF ingestion and processing

- Upload PDFs up to 20 MB.
- Extract plain text, Markdown, or a hybrid of both.
- Apply IEEE-style academic cleaning for common watermarks, footers, abbreviations, and reference sections.
- Chunk content with fixed, recursive, or semantic chunking.
- Configure chunk size and overlap.
- Deduplicate repeated uploads using a SHA-256 cache key.
- Support lightweight upload responses with optional page and chunk content.

### Grounded question answering

- Retrieve relevant chunks from one paper or multiple selected papers.
- Generate responses through Gemini with optional bring-your-own-key (BYOK) support.
- Verify cited filenames and page numbers against retrieved evidence.
- Abstain explicitly when the evidence is insufficient instead of fabricating an answer.
- Preserve valid partial answers where only part of a question is supported.
- Expose retrieval trace data, including retrieved chunks and relevance scores.

### Multi-paper comparison

- Compare selected papers across six fields:
  - Methodology
  - Dataset
  - Sample size
  - Evaluation metrics
  - Reported results
  - Limitations
- Verify structured claims against their source chunks.
- Separate accepted and rejected provenance claims in optional diagnostics.
- Mark fields as not reported when no supporting evidence is available.

### Web interface

- Editorial landing page at `/`.
- Research Lab dashboard at `/dashboard`.
- Drag-and-drop PDF upload and mobile quick-upload support.
- Text, Hybrid, and Markdown parser modes.
- Configurable fixed, recursive, and semantic chunking.
- Formatted answers with citations and copy support.
- Expandable retrieval trace.
- Side-by-side comparison matrix.
- Expandable provenance audit log.
- Memory-only Gemini API-key entry through a dashboard modal.

---

## Architecture

```text
Browser / Next.js frontend
        |
        | HTTP / JSON
        v
FastAPI backend
        |
        +-- PDF extraction and cleaning
        +-- Text chunking
        +-- Embedding generation
        +-- In-memory vector retrieval
        +-- Gemini generation and claim verification
```

### Tech stack

| Area | Technology |
| --- | --- |
| Frontend | Next.js 15, React 19, Tailwind CSS v4 |
| Backend | Python, FastAPI |
| PDF processing | PyMuPDF, pymupdf4llm |
| Chunking | Fixed, recursive, and semantic strategies |
| Embeddings | Sentence Transformers |
| Retrieval | Thread-safe in-memory vector index with cosine similarity |
| AI generation | Google Gemini API |
| Testing | Pytest |

---

## Project structure

```text
ResearchLens-AI/
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── routes/
│   │   │   ├── papers.py
│   │   │   └── qa.py
│   │   ├── schemas/
│   │   │   └── qa.py
│   │   └── services/
│   │       ├── chunking.py
│   │       ├── pdf_service.py
│   │       ├── retrieval.py
│   │       └── qa_service.py
│   └── tests/
├── data/
│   └── benchmark_papers/
├── docs/
├── evaluation/
│   ├── data/
│   ├── reports/
│   ├── eval_chunking.py
│   ├── eval_retrieval.py
│   └── eval_generation.py
├── frontend/
│   ├── public/
│   └── src/
├── requirements.txt
├── pytest.ini
└── README.md
```

---

## Live deployment

- **Frontend:** [https://research-lens-ai-alpha.vercel.app](https://research-lens-ai-alpha.vercel.app)
- **Repository:** [https://github.com/shlokaloni282/Research-Lens-AI](https://github.com/shlokaloni282/Research-Lens-AI)

The frontend is deployed on Vercel. The FastAPI backend is deployed on Render and is configured separately through environment variables and CORS settings.

---

## Run locally

### Backend

From the repository root:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
```

Create an optional `.env` file in the repository root:

```env
GEMINI_API_KEY=your-gemini-api-key
GEMINI_MODEL=gemini-3.5-flash-lite
GEMINI_MAX_OUTPUT_TOKENS=4096
CORS_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
```

The Gemini key is optional when a key is entered in the dashboard. Start the backend:

```powershell
uvicorn backend.app.main:app --reload
```

- API: `http://127.0.0.1:8000`
- Interactive OpenAPI documentation: `http://127.0.0.1:8000/docs`
- Health check: `http://127.0.0.1:8000/health`

### Frontend

In a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000` for the landing page or `http://localhost:3000/dashboard` for the Research Lab.

To connect the frontend to a different backend, create `frontend/.env.local` using [frontend/.env.local.example](frontend/.env.local.example):

```env
NEXT_PUBLIC_API_URL=http://127.0.0.1:8000
```

Restart the Next.js development server after changing environment variables.

---

## API endpoints

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/` | Application status |
| `GET` | `/health` | Backend health check |
| `POST` | `/papers/upload` | Upload and index a PDF |
| `POST` | `/qa/ask` | Ask a grounded question |
| `POST` | `/qa/compare` | Compare multiple selected papers |

### Paper upload options

`POST /papers/upload` accepts:

- `file`: PDF upload
- `strategy`: `fixed`, `recursive`, or `semantic`
- `chunk_size`: integer from 1 to 5000
- `overlap`: integer from 0 to 4999
- `parser`: `text`, `hybrid`, or `markdown`
- `include_content`: `true` or `false`

The overlap must be smaller than the chunk size.

### Gemini BYOK

The `/qa/ask` and `/qa/compare` endpoints accept an optional:

```text
X-Gemini-Api-Key: your-gemini-api-key
```

The key is used for the request and is not persisted by the frontend.

---

## Testing

The backend test configuration is in [pytest.ini](pytest.ini). It sets the project root for test imports and discovers tests under `backend/tests`.

Run the backend suite from the repository root:

```powershell
pytest -v
```

The current suite contains 81 backend tests covering PDF validation and caching, chunking, vector retrieval, grounded answers, citations, abstention, provenance auditing, and Gemini key/error handling.

Verify the frontend production build:

```powershell
cd frontend
npm run build
```

The production build validates the React and TypeScript application and generates the landing page and `/dashboard` route.

---

## RAG evaluation

Evaluation scripts are provided under [evaluation/](evaluation/).

```powershell
# Chunking benchmark
python evaluation/eval_chunking.py --pdf data/benchmark_papers/rng_paper.pdf

# Retrieval benchmark
python evaluation/eval_retrieval.py --pdf data/benchmark_papers/rng_paper.pdf

# End-to-end generation benchmark
python evaluation/eval_generation.py
```

Reports are written to [evaluation/reports/](evaluation/reports/). The supplied benchmark reports include chunking and retrieval results for `rng_paper.pdf`; they should be interpreted as evaluation on that specific corpus and question set rather than as a guarantee for every paper or query.

---

## Deployment

### Vercel frontend

1. Import the GitHub repository into Vercel.
2. Set the project root directory to `frontend`.
3. Configure `NEXT_PUBLIC_API_URL` with the deployed Render backend URL.
4. Deploy the Next.js application.

### Render backend

1. Create a Render Web Service from the GitHub repository.
2. Use `pip install -r requirements.txt` as the build command.
3. Use `uvicorn backend.app.main:app --host 0.0.0.0 --port $PORT` as the start command.
4. Configure `/health` as the health check.
5. Add `CORS_ORIGINS` containing the deployed Vercel origin.
6. Configure `GEMINI_API_KEY` if the backend should provide a shared key, or allow users to enter a key in the dashboard.

### Deployment caveat

The backend currently uses an in-memory vector index. Uploaded papers and embeddings remain available only while the backend process is running. Re-uploading papers is required after a process restart or cold start. Persistent storage and a persistent vector store would be needed for durable cross-session or cross-replicas state.

---

## Author

Built by **Shloka Loni**.
