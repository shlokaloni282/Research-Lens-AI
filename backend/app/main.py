import os

from dotenv import load_dotenv
load_dotenv()

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from backend.app.routes.papers import router as papers_router
from backend.app.routes.qa import router as qa_router

app = FastAPI(
    title="ResearchLens AI",
    description="An AI research assistant for scientific papers",
    version="0.1.0",
)

cors_origins = [
    origin.strip()
    for origin in os.environ.get(
        "CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000"
    ).split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "X-Gemini-Api-Key"],
)


@app.get("/")
def home():
    return {
        "message": "Welcome to ResearchLens AI!",
        "status": "running",
    }


@app.get("/health")
def health_check():
    return {"status": "healthy"}


# Register API routes
app.include_router(papers_router)
app.include_router(qa_router)