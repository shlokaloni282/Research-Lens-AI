"use client";

import { useState } from "react";
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Loader2,
  X,
} from "lucide-react";
import { comparePapers } from "@/lib/api";
import type { ComparisonResponse, PaperComparison, StoredPaper } from "@/lib/types";

const COMPARISON_FIELDS: { key: keyof Omit<PaperComparison, "paper_id">; label: string }[] = [
  { key: "methodology", label: "Methodology" },
  { key: "dataset", label: "Dataset" },
  { key: "sample_size", label: "Sample Size" },
  { key: "evaluation_metrics", label: "Evaluation Metrics" },
  { key: "reported_results", label: "Reported Results" },
  { key: "limitations", label: "Limitations" },
];

interface ComparePanelProps {
  papers: StoredPaper[];
  selectedIds: string[];
  geminiKey: string;
  onRequestApiKey: () => void;
}

export function ComparePanel({
  papers,
  selectedIds,
  geminiKey,
  onRequestApiKey,
}: ComparePanelProps) {
  const [question, setQuestion] = useState(
    "Compare the methodology, datasets, sample sizes, evaluation metrics, reported results, and limitations."
  );
  const [topK, setTopK] = useState(20);
  const [includeDiagnostics, setIncludeDiagnostics] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ComparisonResponse | null>(null);
  const [showDiag, setShowDiag] = useState(false);

  const effectiveTopK = Math.max(topK, selectedIds.length);
  const nameById = new Map(papers.map((p) => [p.paper_id, p.filename]));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (selectedIds.length === 0) {
      setError("Select at least one paper in the corpus panel to compare.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await comparePapers(
        {
          question: question.trim(),
          paper_ids: selectedIds,
          top_k: effectiveTopK,
          include_diagnostics: includeDiagnostics,
        },
        geminiKey || undefined
      );
      setResult(res);
      setShowDiag(false);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Comparison failed.";
      setError(message);
      if (message.toLowerCase().includes("api key")) {
        onRequestApiKey();
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSubmit}
        className="rounded-3xl border border-rule bg-white p-4 shadow-[0_12px_36px_-24px_rgba(17,19,18,0.12)] sm:p-6"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <span className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-ink-soft">
            Selected:{" "}
            <strong className="text-ink">
              {selectedIds.length} paper{selectedIds.length === 1 ? "" : "s"}
            </strong>
          </span>
          <div className="flex items-center gap-4 font-mono text-[10.5px] text-ink-muted">
            <label className="inline-flex items-center gap-2">
              <span>top_k {effectiveTopK}</span>
              <input
                type="range"
                min={Math.max(1, selectedIds.length)}
                max={50}
                value={effectiveTopK}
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
              <span>Audit Log</span>
            </label>
          </div>
        </div>

        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          className="w-full rounded-2xl border border-rule bg-paper-deep/45 px-4 py-3 text-sm text-ink outline-none transition-colors focus:border-forest focus:bg-white"
        />

        <div className="mt-3.5 flex flex-col gap-2.5 sm:mt-4 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-[11px] text-ink-soft sm:text-[11.5px]">
            Balanced per-paper retrieval. Claims are verified verbatim.
          </span>
          <button
            type="submit"
            disabled={loading || selectedIds.length === 0}
            className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-ink px-6 py-2.5 text-xs font-medium text-white transition-all hover:bg-forest disabled:cursor-not-allowed disabled:opacity-45 sm:w-auto"
          >
            {loading ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Aligning
              </>
            ) : (
              <>
                Build Matrix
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

      {!result ? (
        <div className="rounded-3xl border border-dashed border-rule bg-[#FAF9F6] px-5 py-7 text-center sm:p-10">
          <p className="text-base font-light text-ink sm:text-lg">
            Select papers to build a comparison matrix.
          </p>
          <p className="mx-auto mt-2 max-w-md text-xs font-light leading-relaxed text-ink-muted">
            Every selected PDF is aligned across six structured fields, and any
            claim failing verbatim verification is rejected.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10.5px] uppercase tracking-[0.1em] text-ink-soft">
            <span>
              {result.papers.length} Paper
              {result.papers.length === 1 ? "" : "s"} ·{" "}
              {result.retrieved_chunks_count} Chunks
            </span>
            {result.diagnostics && (
              <span>
                {result.diagnostics.accepted_claims.length} Accepted ·{" "}
                {result.diagnostics.rejected_claims.length} Rejected
              </span>
            )}
          </div>

          <div className="overflow-x-auto rounded-3xl border border-rule bg-white shadow-[0_12px_36px_-26px_rgba(17,19,18,0.14)]">
            <table className="w-full min-w-[640px] border-collapse text-left align-top">
              <thead>
                <tr className="border-b border-rule bg-[#FAF9F6]">
                  <th className="w-40 border-r border-rule px-5 py-4 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-soft">
                    Dimension
                  </th>
                  {result.papers.map((paper) => (
                    <th
                      key={paper.paper_id}
                      className="border-r border-rule px-5 py-4 last:border-r-0"
                    >
                      <div className="font-mono text-[10px] uppercase tracking-[0.1em] text-forest">
                        Paper
                      </div>
                      <div className="mt-0.5 text-xs font-medium text-ink">
                        {nameById.get(paper.paper_id) ||
                          paper.paper_id.slice(0, 8)}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {COMPARISON_FIELDS.map(({ key, label }) => (
                  <tr
                    key={key}
                    className="border-b border-rule last:border-b-0"
                  >
                    <td className="border-r border-rule bg-paper-deep/35 px-5 py-4 text-xs font-medium text-ink-muted">
                      {label}
                    </td>
                    {result.papers.map((paper) => {
                      const field = paper[key];
                      return (
                        <td
                          key={`${paper.paper_id}-${key}`}
                          className="border-r border-rule px-5 py-4 last:border-r-0"
                        >
                          {field.claims.length === 0 ? (
                            <span className="text-xs italic text-ink-soft">
                              {field.not_reported ||
                                "Not reported in the retrieved evidence"}
                            </span>
                          ) : (
                            <div className="space-y-2.5">
                              {field.claims.map((c, cIdx) => (
                                <div
                                  key={`${c.chunk_id}-${cIdx}`}
                                  className="rounded-2xl border border-rule bg-[#F5FAF8] px-3.5 py-2.5"
                                >
                                  <p className="text-xs leading-relaxed text-ink">
                                    {c.claim}
                                  </p>
                                  <div className="mt-1.5 flex items-center gap-2 font-mono text-[10px] text-ink-soft">
                                    <span className="truncate">
                                      {c.source_filename}
                                    </span>
                                    <span className="text-forest">
                                      P.{c.page_number}
                                    </span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {result.diagnostics && (
            <div className="overflow-hidden rounded-3xl border border-rule bg-white">
              <button
                type="button"
                onClick={() => setShowDiag((v) => !v)}
                className="flex w-full items-center justify-between px-5 py-3.5 font-mono text-[10.5px] uppercase tracking-[0.12em] text-ink-soft hover:text-ink"
              >
                <span>
                  Provenance audit log ({result.diagnostics.accepted_claims.length}{" "}
                  accepted / {result.diagnostics.rejected_claims.length} rejected)
                </span>
                {showDiag ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
              {showDiag && (
                <div className="grid gap-4 border-t border-rule bg-[#FAF9F6] p-5 lg:grid-cols-2">
                  <div>
                    <h4 className="mb-2.5 inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-forest">
                      <Check className="h-3.5 w-3.5" /> Accepted Claims
                    </h4>
                    <div className="space-y-2">
                      {result.diagnostics.accepted_claims.length === 0 ? (
                        <p className="text-xs text-ink-soft">None</p>
                      ) : (
                        result.diagnostics.accepted_claims.map((c, i) => (
                          <div
                            key={i}
                            className="rounded-2xl border border-forest/20 bg-forest-tint/50 p-3 text-xs"
                          >
                            <div className="font-mono text-[10px] uppercase text-forest">
                              {c.field} · P.{c.page_number}
                            </div>
                            <p className="mt-1 text-ink">{c.claim}</p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                  <div>
                    <h4 className="mb-2.5 inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-signal">
                      <X className="h-3.5 w-3.5" /> Rejected Claims
                    </h4>
                    <div className="space-y-2">
                      {result.diagnostics.rejected_claims.length === 0 ? (
                        <p className="text-xs text-ink-soft">None</p>
                      ) : (
                        result.diagnostics.rejected_claims.map((c, i) => (
                          <div
                            key={i}
                            className="rounded-2xl border border-signal/20 bg-signal-tint/50 p-3 text-xs"
                          >
                            <div className="font-mono text-[10px] uppercase text-signal">
                              {c.field} · {c.reason}
                            </div>
                            <p className="mt-1 text-ink-muted">{c.claim}</p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
