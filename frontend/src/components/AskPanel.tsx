"use client";

import { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  FileText,
  Loader2,
} from "lucide-react";
import { askQuestion } from "@/lib/api";
import { FormattedAnswer } from "@/components/FormattedAnswer";
import type { AnswerResponse, StoredPaper } from "@/lib/types";

const STARTER_PROMPTS = [
  "Summarize the main contribution and methodology.",
  "What datasets and sample sizes were used?",
  "What are the key quantitative results and metrics?",
  "What limitations are explicitly acknowledged?",
];

interface AskPanelProps {
  papers: StoredPaper[];
  selectedIds: string[];
  geminiKey: string;
  onRequestApiKey: () => void;
}

export function AskPanel({
  papers,
  selectedIds,
  geminiKey,
  onRequestApiKey,
}: AskPanelProps) {
  const [question, setQuestion] = useState("");
  const [topK, setTopK] = useState(5);
  const [includeDiagnostics, setIncludeDiagnostics] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<AnswerResponse[]>([]);
  const [openDiagIndex, setOpenDiagIndex] = useState<number | null>(0);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = question.trim();
    if (trimmed.length < 3) {
      setError("Please enter a question with at least 3 characters.");
      return;
    }

    setError(null);
    setLoading(true);
    try {
      const result = await askQuestion(
        {
          question: trimmed,
          paper_ids: selectedIds.length > 0 ? selectedIds : undefined,
          top_k: topK,
          include_diagnostics: includeDiagnostics,
        },
        geminiKey || undefined
      );
      setHistory((prev) => [result, ...prev]);
      setOpenDiagIndex(includeDiagnostics ? 0 : null);
      setQuestion("");
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to answer question.";
      setError(message);
      if (message.toLowerCase().includes("api key")) {
        onRequestApiKey();
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleCopy(text: string, idx: number) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx(null), 1500);
    } catch {
      // Ignore clipboard permission errors
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-7">
      {/* Query composer */}
      <form
        onSubmit={handleSubmit}
        className="rounded-3xl border border-rule bg-white p-4 shadow-[0_12px_36px_-24px_rgba(17,19,18,0.12)] sm:p-6"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <span className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-ink-soft">
            Scope:{" "}
            <strong className="text-ink">
              {selectedIds.length > 0
                ? `${selectedIds.length} selected`
                : `All (${papers.length})`}
            </strong>
          </span>
          <div className="flex items-center gap-4 font-mono text-[10.5px] text-ink-muted">
            <label className="inline-flex items-center gap-2">
              <span>top_k {topK}</span>
              <input
                type="range"
                min={1}
                max={20}
                value={topK}
                onChange={(e) => setTopK(Number(e.target.value))}
                className="w-20 accent-[#1F6B56]"
              />
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={includeDiagnostics}
                onChange={(e) => setIncludeDiagnostics(e.target.checked)}
                className="accent-[#1F6B56]"
              />
              <span>Trace</span>
            </label>
          </div>
        </div>

        <textarea
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          rows={2}
          placeholder="Ask a question about methods, datasets, or results..."
          className="w-full resize-none rounded-2xl border border-rule bg-paper-deep/45 px-3.5 py-2.5 text-sm leading-relaxed text-ink placeholder:text-ink-soft outline-none transition-colors focus:border-forest focus:bg-white sm:px-4 sm:py-3"
        />

        {/* Starter prompt chips */}
        {papers.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {STARTER_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => setQuestion(prompt)}
                className="rounded-full border border-rule bg-white px-3 py-1 text-[11px] text-ink-muted transition-colors hover:border-forest hover:text-forest"
              >
                {prompt}
              </button>
            ))}
          </div>
        )}

        <div className="mt-3.5 flex flex-col gap-2.5 sm:mt-4 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-[11px] text-ink-soft sm:text-[11.5px]">
            Strictly grounded in retrieved chunks. Missing evidence abstains.
          </span>
          <button
            type="submit"
            disabled={loading || papers.length === 0}
            className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-ink px-6 py-2.5 text-xs font-medium text-white transition-all hover:bg-forest disabled:cursor-not-allowed disabled:opacity-45 sm:w-auto"
          >
            {loading ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Retrieving
              </>
            ) : (
              <>
                Ask Question
                <ArrowRight className="h-3.5 w-3.5" />
              </>
            )}
          </button>
        </div>

        {error && (
          <div className="mt-3 rounded-2xl bg-signal-tint px-3.5 py-2.5 text-xs text-signal">
            {error}
          </div>
        )}
      </form>

      {/* Results stream */}
      {history.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-rule bg-[#FAF9F6] px-5 py-7 text-center sm:p-10">
          <p className="text-base font-light text-ink sm:text-lg">
            Ready to inspect your literature.
          </p>
          <p className="mx-auto mt-1.5 max-w-md text-xs font-light leading-relaxed text-ink-muted">
            {papers.length === 0
              ? "Tap the paper icon above to upload a PDF, then ask a grounded question."
              : "Pick a starter prompt above or ask your own question."}
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {history.map((item, idx) => {
            const diagOpen = openDiagIndex === idx;
            return (
              <article
                key={`${item.question}-${idx}`}
                className="overflow-hidden rounded-3xl border border-rule bg-white shadow-[0_12px_36px_-26px_rgba(17,19,18,0.14)]"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-rule px-6 py-4">
                  <p className="text-sm font-medium text-ink">{item.question}</p>
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium ${
                        item.has_sufficient_evidence
                          ? "bg-forest-tint text-forest"
                          : "bg-signal-tint text-signal"
                      }`}
                    >
                      {item.has_sufficient_evidence ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <AlertTriangle className="h-3.5 w-3.5" />
                      )}
                      {item.has_sufficient_evidence ? "Verified" : "Abstained"}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(item.answer, idx)}
                      className="rounded-full p-1.5 text-ink-soft transition-colors hover:bg-paper-deep hover:text-ink"
                      aria-label="Copy answer"
                    >
                      {copiedIdx === idx ? (
                        <Check className="h-3.5 w-3.5 text-forest" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="px-6 py-5">
                  <FormattedAnswer text={item.answer} />

                  {item.citations.length > 0 && (
                    <div className="mt-5 flex flex-wrap gap-2 border-t border-rule pt-4">
                      {item.citations.map((c, cIdx) => (
                        <span
                          key={`${c.source_filename}-${c.page_number}-${cIdx}`}
                          className="inline-flex items-center gap-2 rounded-full border border-rule bg-paper-deep px-3 py-1 font-mono text-[11px]"
                        >
                          <FileText className="h-3 w-3 text-forest" />
                          <span className="max-w-[180px] truncate text-ink">
                            {c.source_filename}
                          </span>
                          <span className="text-forest">P.{c.page_number}</span>
                          {c.score !== null && (
                            <span className="text-ink-soft">
                              {c.score.toFixed(3)}
                            </span>
                          )}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {item.diagnostics && (
                    <div className="border-t border-rule bg-[#FAF9F6]">
                      <button
                        type="button"
                        onClick={() => setOpenDiagIndex(diagOpen ? null : idx)}
                        className="flex w-full items-center justify-between px-6 py-3 font-mono text-[10.5px] uppercase tracking-[0.12em] text-ink-soft hover:text-ink"
                      >
                        <span>
                          Retrieval trace · {item.retrieved_chunks_count} chunks
                        </span>
                        {diagOpen ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                      </button>

                      {diagOpen && (
                        <div className="space-y-2.5 border-t border-rule p-4">
                          {item.abstention_reason && (
                            <div className="rounded-2xl border border-signal/20 bg-signal-tint px-3.5 py-2.5 text-xs text-signal">
                              Abstention reason: {item.abstention_reason}
                            </div>
                          )}

                          {item.retrieved_chunks_count === 0 && (
                            <p className="rounded-2xl border border-rule bg-white p-3.5 text-xs text-ink-muted">
                              No chunks retrieved.
                            </p>
                          )}

                          {item.diagnostics.raw_llm_output !== null &&
                            item.diagnostics.raw_llm_output !== undefined && (
                              <div className="rounded-2xl border border-rule bg-white p-3.5">
                                <p className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-ink-soft">
                                  Raw LLM output
                                </p>
                                <pre className="whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-ink-muted">
                                  {typeof item.diagnostics.raw_llm_output === "string"
                                    ? item.diagnostics.raw_llm_output
                                    : JSON.stringify(
                                        item.diagnostics.raw_llm_output,
                                        null,
                                        2
                                      )}
                                </pre>
                              </div>
                            )}

                          {item.diagnostics.retrieved_chunks.map(
                            (chunk, chunkIdx) => (
                              <div
                                key={`${chunk.chunk_id}-${chunkIdx}`}
                                className="rounded-2xl border border-rule bg-white p-3.5"
                              >
                                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] text-ink-soft">
                                  <span>
                                    [{chunkIdx + 1}] {chunk.source_filename} · P.
                                    {chunk.page_number ?? "?"}
                                  </span>
                                  <span className="text-forest">
                                    cos{" "}
                                    {chunk.score !== null
                                      ? chunk.score.toFixed(4)
                                      : "n/a"}
                                  </span>
                                </div>
                                <p className="whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-ink-muted">
                                  {chunk.text}
                                </p>
                              </div>
                            )
                          )}
                        </div>
                      )}
                    </div>
                  )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
