"use client";

import { useRef, useState } from "react";
import {
  CheckSquare,
  ChevronDown,
  ChevronUp,
  FileUp,
  Loader2,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { uploadPaper } from "@/lib/api";
import type { ChunkingStrategy, ParserMode, StoredPaper } from "@/lib/types";

interface PaperLibraryProps {
  papers: StoredPaper[];
  selectedIds: string[];
  backendOnline: boolean | null;
  onToggleSelect: (paperId: string) => void;
  onSelectAll: () => void;
  onClearSelection: () => void;
  onPaperUploaded: (paper: StoredPaper) => void;
  onRemovePaper: (paperId: string) => void;
  onClearLibrary: () => void;
  onCloseMobile?: () => void;
}

export function PaperLibrary({
  papers,
  selectedIds,
  backendOnline,
  onToggleSelect,
  onSelectAll,
  onClearSelection,
  onPaperUploaded,
  onRemovePaper,
  onClearLibrary,
  onCloseMobile,
}: PaperLibraryProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [strategy, setStrategy] = useState<ChunkingStrategy>("recursive");
  const [parser, setParser] = useState<ParserMode>("hybrid");
  const [chunkSize, setChunkSize] = useState(500);
  const [overlap, setOverlap] = useState(50);
  const [showConfig, setShowConfig] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      setError("Only PDF files are supported.");
      return;
    }
    if (overlap >= chunkSize) {
      setError("Overlap must be smaller than chunk size.");
      return;
    }

    setUploading(true);
    try {
      const res = await uploadPaper(file, {
        strategy,
        chunk_size: chunkSize,
        overlap,
        parser,
      });
      onPaperUploaded({
        paper_id: res.paper_id,
        filename: res.filename,
        total_pages: res.total_pages,
        chunking_method: res.chunking_method,
        parser: res.parser ?? parser,
        chunk_count: res.chunk_count,
        chunk_size: res.chunk_size,
        overlap: res.overlap,
        uploaded_at: new Date().toISOString(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  return (
    <aside className="flex h-full flex-col bg-[#FAF9F6]">
      {/* Status header */}
      <div className="flex items-center justify-between border-b border-rule px-5 py-3.5">
        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-soft">
          Paper Corpus
        </span>
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.08em] text-ink-muted">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                backendOnline === true
                  ? "bg-forest"
                  : backendOnline === false
                  ? "bg-signal"
                  : "bg-ink-soft"
              }`}
            />
            {backendOnline === true
              ? "Online"
              : backendOnline === false
              ? "Offline"
              : "Checking"}
          </span>
          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              className="rounded-full p-1 text-ink-soft hover:bg-rule hover:text-ink lg:hidden"
              aria-label="Close corpus panel"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Upload box */}
      <div className="border-b border-rule p-4">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            handleFile(e.dataTransfer.files[0]);
          }}
          onClick={() => !uploading && fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              fileInputRef.current?.click();
            }
          }}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed px-4 py-6 text-center transition-all ${
            dragging
              ? "border-forest bg-forest-tint/70"
              : "border-rule-strong bg-white hover:border-forest hover:bg-forest-tint/25"
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,application/pdf"
            className="hidden"
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
          {uploading ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin text-forest" />
              <p className="mt-2 text-xs font-medium text-forest">
                Indexing PDF...
              </p>
            </>
          ) : (
            <>
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-forest-tint text-forest">
                <FileUp className="h-4 w-4" />
              </div>
              <p className="mt-2.5 text-xs font-medium text-ink">
                Drop PDF or click to upload
              </p>
              <p className="mt-0.5 font-mono text-[10px] text-ink-soft">
                MAX 20 MB · {parser.toUpperCase()} · {strategy.toUpperCase()} ({chunkSize}/{overlap})
              </p>
            </>
          )}
        </div>

        {/* Collapsible chunking config */}
        <button
          type="button"
          onClick={() => setShowConfig((v) => !v)}
          className="mt-3 flex w-full items-center justify-between px-1 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-soft hover:text-ink"
        >
          <span>Chunking settings</span>
          {showConfig ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
        </button>

        {showConfig && (
          <div className="mt-2.5 space-y-3 rounded-2xl border border-rule bg-white p-3.5">
            <div>
              <label className="block font-mono text-[10px] uppercase tracking-[0.1em] text-ink-soft">
                Parser Mode
              </label>
              <div className="mt-1.5 grid grid-cols-3 gap-1">
                {(["text", "hybrid", "markdown"] as ParserMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setParser(mode)}
                    className={`rounded-full py-1.5 font-mono text-[10px] uppercase transition-colors ${
                      parser === mode
                        ? "bg-forest text-white"
                        : "bg-paper-deep text-ink-muted hover:text-ink"
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block font-mono text-[10px] uppercase tracking-[0.1em] text-ink-soft">
                Strategy
              </label>
              <div className="mt-1.5 grid grid-cols-3 gap-1">
                {(["fixed", "recursive", "semantic"] as ChunkingStrategy[]).map(
                  (option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setStrategy(option)}
                      className={`rounded-full py-1.5 font-mono text-[10px] uppercase transition-colors ${
                        strategy === option
                          ? "bg-ink text-white"
                          : "bg-paper-deep text-ink-muted hover:text-ink"
                      }`}
                    >
                      {option}
                    </button>
                  )
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-mono text-[10px] uppercase tracking-[0.1em] text-ink-soft">
                  Chunk Size
                </label>
                <input
                  type="number"
                  min={100}
                  max={5000}
                  step={50}
                  value={chunkSize}
                  onChange={(e) => setChunkSize(Number(e.target.value) || 500)}
                  className="mt-1 w-full rounded-xl border border-rule bg-paper-deep/50 px-2.5 py-1.5 font-mono text-xs text-ink outline-none focus:border-forest focus:bg-white"
                />
              </div>
              <div>
                <label className="block font-mono text-[10px] uppercase tracking-[0.1em] text-ink-soft">
                  Overlap
                </label>
                <input
                  type="number"
                  min={0}
                  max={4999}
                  step={10}
                  value={overlap}
                  onChange={(e) => setOverlap(Number(e.target.value) || 0)}
                  className="mt-1 w-full rounded-xl border border-rule bg-paper-deep/50 px-2.5 py-1.5 font-mono text-xs text-ink outline-none focus:border-forest focus:bg-white"
                />
              </div>
            </div>
          </div>
        )}

        {error && (
          <div className="mt-2.5 rounded-xl bg-signal-tint px-3 py-2 text-[11.5px] text-signal">
            {error}
          </div>
        )}
      </div>

      {/* Library list */}
      <div className="flex items-center justify-between border-b border-rule px-5 py-2.5">
        <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-soft">
          {papers.length} Indexed · {selectedIds.length} Selected
        </span>
        {papers.length > 0 && (
          <div className="flex items-center gap-2 font-mono text-[10px] uppercase">
            <button
              type="button"
              onClick={
                selectedIds.length === papers.length
                  ? onClearSelection
                  : onSelectAll
              }
              className="text-forest hover:underline"
            >
              {selectedIds.length === papers.length ? "None" : "All"}
            </button>
            <span className="text-rule-strong">|</span>
            <button
              type="button"
              onClick={onClearLibrary}
              className="text-ink-soft hover:text-signal"
            >
              Clear
            </button>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-3.5">
        {papers.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-rule bg-white/70 px-4 py-8 text-center">
            <p className="text-sm font-medium text-ink-muted">
              No papers indexed yet
            </p>
            <p className="mt-1 text-xs font-light text-ink-soft">
              Upload one or more PDFs above to ask grounded questions or compare
              studies.
            </p>
          </div>
        ) : (
          <ul className="space-y-2">
            {papers.map((paper) => {
              const selected = selectedIds.includes(paper.paper_id);
              return (
                <li
                  key={paper.paper_id}
                  className={`group rounded-2xl border transition-all ${
                    selected
                      ? "border-forest/40 bg-forest-tint/45"
                      : "border-rule bg-white hover:border-rule-strong"
                  }`}
                >
                  <div className="flex items-start gap-2.5 p-3">
                    <button
                      type="button"
                      onClick={() => onToggleSelect(paper.paper_id)}
                      className="mt-0.5 shrink-0 text-forest"
                      aria-label={`Select ${paper.filename}`}
                    >
                      {selected ? (
                        <CheckSquare className="h-4 w-4" />
                      ) : (
                        <Square className="h-4 w-4 text-ink-soft" />
                      )}
                    </button>
                    <div
                      className="min-w-0 flex-1 cursor-pointer"
                      onClick={() => onToggleSelect(paper.paper_id)}
                    >
                      <p
                        className="truncate text-xs font-medium text-ink"
                        title={paper.filename}
                      >
                        {paper.filename}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[10px] text-ink-soft">
                        <span>{paper.total_pages} pp</span>
                        <span>{paper.chunk_count} chunks</span>
                        <span className="uppercase text-forest">
                          {paper.chunking_method}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemovePaper(paper.paper_id)}
                      className="shrink-0 rounded-full p-1 text-ink-soft transition-colors hover:bg-signal-tint hover:text-signal sm:opacity-0 sm:group-hover:opacity-100"
                      aria-label={`Remove ${paper.filename}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </aside>
  );
}
