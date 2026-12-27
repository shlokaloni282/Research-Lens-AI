"""
Retrieval Service for ResearchLens AI.

Provides an in-memory vector index powered by SentenceTransformers (all-MiniLM-L6-v2).
Stores chunk text with page and paper metadata, and supports cosine similarity search
with optional paper filtering (by paper_id or source_filename) and cross-paper search.
"""

from collections import OrderedDict
import threading
from typing import Any, Dict, List, Optional
import numpy as np

from backend.app.services.chunking import get_model


class InMemoryVectorIndex:
    """
    Beginner-friendly in-memory vector store using NumPy for cosine similarity.
    
    Each stored record contains:
      - chunk_id (str)
      - paper_id (str)
      - source_filename (str)
      - page_number (int)
      - chunking_method (str)
      - text (str)
      - embedding (np.ndarray, normalized)
    """

    def __init__(self, model=None, query_cache_size: int = 128):
        self._model = model if model is not None else get_model()
        self._chunks: List[Dict[str, Any]] = []
        self._embeddings: Optional[np.ndarray] = None  # 2D array of shape (N, dim)
        self._lock = threading.RLock()
        self._query_cache_size = max(0, query_cache_size)
        self._query_cache: OrderedDict[str, np.ndarray] = OrderedDict()

    def _encode_batch(self, texts: List[str], batch_size: int = 64) -> np.ndarray:
        """Encodes texts in batches; falls back cleanly for lightweight test doubles."""
        try:
            embeddings = self._model.encode(
                texts,
                normalize_embeddings=True,
                batch_size=batch_size,
                show_progress_bar=False,
            )
        except TypeError:
            embeddings = self._model.encode(texts, normalize_embeddings=True)
        return np.asarray(embeddings, dtype=np.float32)

    def _encode_query(self, query: str) -> np.ndarray:
        """Encodes a query with a small per-instance LRU cache (speeds up multi-paper compare)."""
        normalized = query.strip()
        if self._query_cache_size > 0:
            with self._lock:
                cached = self._query_cache.get(normalized)
                if cached is not None:
                    self._query_cache.move_to_end(normalized)
                    return cached

        query_vec = self._encode_batch([normalized], batch_size=1)[0]

        if self._query_cache_size > 0:
            with self._lock:
                self._query_cache[normalized] = query_vec
                self._query_cache.move_to_end(normalized)
                while len(self._query_cache) > self._query_cache_size:
                    self._query_cache.popitem(last=False)

        return query_vec

    def add_chunks(self, chunks: List[Dict[str, Any]]) -> int:
        """
        Embeds and stores a list of chunk dicts.
        
        Expected keys per chunk:
          - chunk_id, paper_id, page_number, chunking_method, text
          - optional: source_filename
        
        Returns the number of chunks added.
        """
        valid_chunks = [c for c in chunks if c.get("text", "").strip()]
        if not valid_chunks:
            return 0

        texts = [c["text"] for c in valid_chunks]
        # normalize_embeddings=True ensures embeddings have unit norm (L2 = 1.0)
        # Therefore, dot product directly equals cosine similarity!
        new_embeddings = self._encode_batch(texts, batch_size=64)

        # Prepare records before mutating index state so updates stay atomic
        chunk_records = [
            {
                "chunk_id": c.get("chunk_id"),
                "paper_id": c.get("paper_id"),
                "source_filename": c.get("source_filename", ""),
                "page_number": c.get("page_number"),
                "chunking_method": c.get("chunking_method"),
                "text": c.get("text"),
            }
            for c in valid_chunks
        ]

        with self._lock:
            if self._embeddings is None or len(self._chunks) == 0:
                updated_embeddings = new_embeddings
            else:
                updated_embeddings = np.vstack([self._embeddings, new_embeddings])

            self._embeddings = updated_embeddings
            self._chunks.extend(chunk_records)

        return len(valid_chunks)

    def search(
        self,
        query: str,
        top_k: int = 5,
        paper_id: Optional[str] = None,
        source_filename: Optional[str] = None,
        paper_ids: Optional[List[str]] = None,
    ) -> List[Dict[str, Any]]:
        """
        Finds the top-k most similar chunks to a query.

        Parameters:
          query: User query or research question.
          top_k: Number of results to return.
          paper_id: Optional filter. If specified, only chunks from this paper_id are searched.
          paper_ids: Optional set of paper IDs. If specified, only chunks from selected papers are searched.
                     An empty list returns no results.
          source_filename: Optional filter. If specified, only chunks from this filename are searched.
                           If neither is specified, performs cross-paper search.

        Returns:
          List of result dicts, sorted by similarity score descending:
          [
            {
              "chunk_id": ...,
              "paper_id": ...,
              "source_filename": ...,
              "page_number": ...,
              "chunking_method": ...,
              "text": ...,
              "score": float (cosine similarity between -1.0 and 1.0)
            },
            ...
          ]
        """
        if not query.strip():
            return []
        if paper_ids is not None and len(paper_ids) == 0:
            return []

        with self._lock:
            if self._embeddings is None or len(self._chunks) == 0:
                return []

            # 1. Determine candidate indices based on filters
            candidate_indices: List[int] = []
            selected_paper_ids = set(paper_ids) if paper_ids is not None else None
            for idx, chunk in enumerate(self._chunks):
                if paper_id is not None and chunk.get("paper_id") != paper_id:
                    continue
                if selected_paper_ids is not None and chunk.get("paper_id") not in selected_paper_ids:
                    continue
                if source_filename is not None and chunk.get("source_filename") != source_filename:
                    continue
                candidate_indices.append(idx)

            if not candidate_indices:
                return []

            # Snapshot candidate vectors and metadata under lock
            candidate_vectors = self._embeddings[candidate_indices].copy()
            candidate_chunks = [dict(self._chunks[idx]) for idx in candidate_indices]

        # 2. Encode query vector outside the lock (cached per instance)
        query_vec = self._encode_query(query)

        # 3. Calculate cosine similarity for candidate chunks
        scores = np.dot(candidate_vectors, query_vec)

        # 4. Select top_k efficiently with argpartition for larger candidate sets
        top_k = max(1, min(top_k, len(candidate_chunks)))
        if len(scores) > top_k * 2:
            partial = np.argpartition(scores, -top_k)[-top_k:]
            ranked_local_indices = partial[np.argsort(scores[partial])[::-1]]
        else:
            ranked_local_indices = np.argsort(scores)[::-1][:top_k]

        results = []
        for local_idx in ranked_local_indices:
            chunk_data = candidate_chunks[local_idx]
            chunk_data["score"] = round(float(scores[local_idx]), 4)
            results.append(chunk_data)

        return results

    def get_first_page_chunks(
        self,
        paper_id: Optional[str] = None,
        source_filename: Optional[str] = None,
        paper_ids: Optional[List[str]] = None,
        limit_per_paper: int = 2,
    ) -> List[Dict[str, Any]]:
        """
        Returns page-1 chunks (title/abstract) for matching papers so overview
        and summary questions always have the paper's opening context.
        """
        if paper_ids is not None and len(paper_ids) == 0:
            return []

        selected_paper_ids = set(paper_ids) if paper_ids is not None else None
        per_paper_count: Dict[str, int] = {}
        results: List[Dict[str, Any]] = []

        with self._lock:
            for chunk in self._chunks:
                if chunk.get("page_number") != 1:
                    continue
                pid = chunk.get("paper_id") or ""
                if paper_id is not None and pid != paper_id:
                    continue
                if selected_paper_ids is not None and pid not in selected_paper_ids:
                    continue
                if source_filename is not None and chunk.get("source_filename") != source_filename:
                    continue
                count = per_paper_count.get(pid, 0)
                if count >= limit_per_paper:
                    continue
                per_paper_count[pid] = count + 1
                item = dict(chunk)
                item["score"] = None
                results.append(item)

        return results

    def get_paper_ids(self) -> List[str]:
        """Returns a list of unique paper_ids present in the index."""
        with self._lock:
            return sorted(list(set(c["paper_id"] for c in self._chunks if c.get("paper_id"))))

    def get_source_filenames(self) -> List[str]:
        """Returns a list of unique source_filenames present in the index."""
        with self._lock:
            return sorted(list(set(c["source_filename"] for c in self._chunks if c.get("source_filename"))))

    def clear(self) -> None:
        """Clears all indexed chunks, embeddings, and cached query vectors."""
        with self._lock:
            self._chunks.clear()
            self._embeddings = None
            self._query_cache.clear()

    def __len__(self) -> int:
        with self._lock:
            return len(self._chunks)


# Module-level default index for convenience
_default_index: Optional[InMemoryVectorIndex] = None


def get_default_vector_index() -> InMemoryVectorIndex:
    """Returns a shared InMemoryVectorIndex instance."""
    global _default_index
    if _default_index is None:
        _default_index = InMemoryVectorIndex()
    return _default_index
