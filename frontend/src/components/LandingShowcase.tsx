"use client";

import { useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Database,
  FileText,
  Layers,
  ShieldCheck,
  Sparkles,
  Upload,
} from "lucide-react";

const FLOW_STEPS = [
  {
    id: "ingest",
    number: "01",
    title: "Upload & Extract",
    short: "PDF to numbered pages",
    endpoint: "POST /papers/upload",
    accent: "bg-forest-tint text-forest border-forest/20",
    dot: "bg-forest",
    icon: Upload,
    summary:
      "Every uploaded PDF is read page by page via PyMuPDF inside a worker thread so exact page provenance is preserved from byte one.",
    details: [
      "Rejects corrupt, encrypted, or >20 MB files before parsing",
      "Strips noisy IEEE Xplore watermarks and conference footers",
      "Detects and trims trailing References sections when requested",
    ],
  },
  {
    id: "chunk",
    number: "02",
    title: "Segment Text",
    short: "Fixed, Recursive, or Semantic",
    endpoint: "chunking.py",
    accent: "bg-sky-soft text-[#2E5E7E] border-[#7CB4E8]/35",
    dot: "bg-[#7CB4E8]",
    icon: Layers,
    summary:
      "Choose how your paper is split into retrievable units—balancing chunk size, sentence integrity, and overlap around technical terminology.",
    details: [
      "Fixed sliding window for maximum fact retention on dense tables",
      "Recursive hierarchy respecting paragraphs, lines, and sentences",
      "Semantic clustering with pysbd + all-MiniLM-L6-v2 embeddings",
    ],
  },
  {
    id: "index",
    number: "03",
    title: "Vector Index",
    short: "Normalized cosine store",
    endpoint: "InMemoryVectorIndex",
    accent: "bg-amber-soft text-[#946416] border-[#F2C46D]/45",
    dot: "bg-[#F2C46D]",
    icon: Database,
    summary:
      "Each chunk is embedded and stored atomically with thread-safe locking alongside its paper ID, filename, page number, and chunk ID.",
    details: [
      "L2-normalized vectors turn dot product into exact cosine similarity",
      "Supports single-paper, multi-paper, and cross-corpus filtering",
      "Balanced per-paper allocation prevents long PDFs from dominating",
    ],
  },
  {
    id: "generate",
    number: "04",
    title: "Grounded Reasoning",
    short: "Gemini with strict rules",
    endpoint: "POST /qa/ask · /qa/compare",
    accent: "bg-lavender-soft text-[#5A4B8A] border-[#B5A8E0]/45",
    dot: "bg-[#B5A8E0]",
    icon: Sparkles,
    summary:
      "Retrieved passages are passed to Gemini at temperature 0 with strict grounding prompts that forbid invented facts, citations, or extrapolation.",
    details: [
      "Retry and exponential backoff on transient 429 / 5xx responses",
      "Structured 6-field JSON extraction for multi-paper comparison",
      "Configurable top_k and output token budget for large studies",
    ],
  },
  {
    id: "verify",
    number: "05",
    title: "Verify & Cite",
    short: "Zero fabricated citations",
    endpoint: "qa_service.py",
    accent: "bg-signal-tint text-signal border-signal/25",
    dot: "bg-signal",
    icon: ShieldCheck,
    summary:
      "Before anything reaches your screen, citations are matched against retrieved chunks and comparison claims are checked verbatim.",
    details: [
      "Exact filename and page matching drops hallucinated citations",
      "Nuanced partial answers keep valid citations instead of wiping them",
      "Explicit abstention when retrieved context lacks enough evidence",
    ],
  },
];

const SAMPLE_QUERIES = [
  {
    id: "power",
    label: "Power & clock rate",
    question:
      "What is the power dissipation and maximum clock rate of the proposed RNG design?",
    verified: true,
    answer:
      "The proposed 2-layer RNG dissipates 23.4 mW at a maximal clock rate of 100 MHz, fabricated in a 40-nm CMOS process with an entire chip area of 116×84 µm².",
    citation: { file: "rng_paper.pdf", page: "P.03", score: "0.6429" },
  },
  {
    id: "monobit",
    label: "Monobit test criteria",
    question:
      "What are the passing criteria for the Monobit Test in the statistical evaluation?",
    verified: true,
    answer:
      "On a 20,000-bit output stream, the Monobit Test is passed when the number of ones satisfies 9,654 < X < 10,346.",
    citation: { file: "rng_paper.pdf", page: "P.04", score: "0.4955" },
  },
  {
    id: "battery",
    label: "Unanswerable control",
    question:
      "What was the measured physical battery lifetime of the RNG chip in a wearable device?",
    verified: false,
    answer:
      "The provided paper context does not contain sufficient information to answer this question.",
    citation: null,
  },
];

const STRATEGY_METRICS = [
  {
    key: "fixed",
    name: "Fixed",
    meta: "500 chars / 50 overlap",
    hit1: 87.5,
    hit5: 87.5,
    mrr: 0.875,
    chunks: 27,
    accent: "bg-[#5BB89E]",
    textAccent: "text-forest",
  },
  {
    key: "recursive",
    name: "Recursive",
    meta: "Hierarchical splits",
    hit1: 50.0,
    hit5: 75.0,
    mrr: 0.5563,
    chunks: 26,
    accent: "bg-[#6EA8E0]",
    textAccent: "text-[#2E5E7E]",
  },
  {
    key: "semantic",
    name: "Semantic",
    meta: "pysbd + MiniLM similarity",
    hit1: 37.5,
    hit5: 62.5,
    mrr: 0.4792,
    chunks: 55,
    accent: "bg-[#EC8C78]",
    textAccent: "text-signal",
  },
];

export function HowItWorksFlow() {
  const [activeIdx, setActiveIdx] = useState(0);
  const current = FLOW_STEPS[activeIdx];
  const ActiveIcon = current.icon;

  return (
    <div className="space-y-8">
      {/* Horizontal 5-node flow strip (snap-scroll on mobile, 5-col grid on desktop) */}
      <div className="-mx-6 flex snap-x snap-mandatory gap-2.5 overflow-x-auto px-6 pb-2 md:mx-0 md:grid md:grid-cols-5 md:gap-3 md:overflow-visible md:px-0 md:pb-0">
        {FLOW_STEPS.map((step, idx) => {
          const Icon = step.icon;
          const active = idx === activeIdx;
          return (
            <button
              key={step.id}
              type="button"
              onClick={() => setActiveIdx(idx)}
              className={`group relative flex w-[170px] shrink-0 snap-start flex-col items-start rounded-2xl border p-4 text-left transition-all duration-300 md:w-auto ${
                active
                  ? "border-ink bg-white shadow-[0_14px_36px_-18px_rgba(17,19,18,0.18)] md:-translate-y-0.5"
                  : "border-rule bg-white/75 hover:border-rule-strong hover:bg-white"
              }`}
            >
              <div className="flex w-full items-center justify-between">
                <span className="font-mono text-[10px] tracking-[0.12em] text-ink-soft">
                  {step.number}
                </span>
                <Icon
                  className={`h-4 w-4 transition-colors ${
                    active ? "text-ink" : "text-ink-soft group-hover:text-forest"
                  }`}
                />
              </div>
              <p className="mt-3 text-[14px] font-medium text-ink">
                {step.title}
              </p>
              <p className="mt-0.5 text-[11.5px] font-light text-ink-muted">
                {step.short}
              </p>

              {/* Connecting arrow indicator on desktop */}
              {idx < FLOW_STEPS.length - 1 && (
                <ArrowRight className="pointer-events-none absolute -right-2.5 top-1/2 z-10 hidden h-3.5 w-3.5 -translate-y-1/2 rounded-full bg-white text-ink-soft md:block" />
              )}
            </button>
          );
        })}
      </div>

      {/* Active step detail card */}
      <div className="rounded-3xl border border-rule bg-white p-5 shadow-[0_16px_48px_-28px_rgba(17,19,18,0.12)] sm:p-7 md:p-9">
        <div className="grid gap-8 md:grid-cols-12 md:items-center">
          <div className="md:col-span-7">
            <div className="flex flex-wrap items-center gap-3">
              <span
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 font-mono text-[10px] uppercase tracking-[0.1em] ${current.accent}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${current.dot}`} />
                Step {current.number}
              </span>
              <span className="font-mono text-[11px] text-ink-soft">
                {current.endpoint}
              </span>
            </div>

            <div className="mt-4 flex items-center gap-3">
              <ActiveIcon className="h-5 w-5 text-ink" />
              <h3 className="text-2xl font-light tracking-[-0.02em] text-ink">
                {current.title}
              </h3>
            </div>

            <p className="mt-3 max-w-xl text-[15px] font-light leading-[1.7] text-ink-muted">
              {current.summary}
            </p>
          </div>

          <div className="space-y-2.5 md:col-span-5 md:border-l md:border-rule md:pl-8">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-soft">
              What happens under the hood
            </p>
            {current.details.map((detail) => (
              <div
                key={detail}
                className="flex items-start gap-2.5 text-[13px] font-light leading-relaxed text-ink"
              >
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-forest" />
                <span>{detail}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function LiveQueryPreview() {
  const [activeId, setActiveId] = useState(SAMPLE_QUERIES[0].id);
  const current =
    SAMPLE_QUERIES.find((q) => q.id === activeId) ?? SAMPLE_QUERIES[0];

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-6 flex flex-wrap justify-center gap-2">
        {SAMPLE_QUERIES.map((q) => (
          <button
            key={q.id}
            type="button"
            onClick={() => setActiveId(q.id)}
            className={`rounded-full px-4 py-1.5 text-xs transition-all duration-200 ${
              activeId === q.id
                ? "bg-ink text-white shadow-sm"
                : "border border-rule bg-white text-ink-muted hover:border-ink hover:text-ink"
            }`}
          >
            {q.label}
          </button>
        ))}
      </div>

      <div className="rounded-3xl border border-rule bg-white p-5 shadow-[0_18px_56px_-30px_rgba(17,19,18,0.14)] sm:p-7 md:p-10">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-rule pb-5">
          <div>
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-soft">
              Query
            </span>
            <p className="mt-1.5 text-[15px] font-medium text-ink">
              {current.question}
            </p>
          </div>
          <span
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium ${
              current.verified
                ? "bg-forest-tint text-forest"
                : "bg-signal-tint text-signal"
            }`}
          >
            {current.verified ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <AlertCircle className="h-3.5 w-3.5" />
            )}
            {current.verified ? "Verified evidence" : "Correctly abstained"}
          </span>
        </div>

        <p className="mt-6 text-[17.5px] font-light leading-[1.7] text-ink">
          {current.answer}
        </p>

        {current.citation && (
          <div className="mt-6 flex flex-wrap items-center gap-2.5 border-t border-rule pt-5">
            <span className="inline-flex items-center gap-2 rounded-full border border-rule bg-paper-deep px-3.5 py-1.5 font-mono text-[11px] text-ink">
              <FileText className="h-3.5 w-3.5 text-forest" />
              {current.citation.file}
              <span className="text-forest">{current.citation.page}</span>
              <span className="text-ink-soft">
                cos {current.citation.score}
              </span>
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

export function BenchmarkBars() {
  return (
    <div className="grid gap-5 md:grid-cols-3">
      {STRATEGY_METRICS.map((item) => (
        <div
          key={item.key}
          className="group rounded-3xl border border-rule bg-white p-7 transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_18px_40px_-24px_rgba(17,19,18,0.16)]"
        >
          <div className="flex items-baseline justify-between">
            <h3 className="text-lg font-medium text-ink">{item.name}</h3>
            <span className="font-mono text-[11px] text-ink-soft">
              {item.chunks} chunks
            </span>
          </div>
          <p className="mt-0.5 text-xs text-ink-soft">{item.meta}</p>

          <div className="mt-6 space-y-4">
            <div>
              <div className="mb-1.5 flex justify-between font-mono text-[11px]">
                <span className="text-ink-muted">Hit @ 1</span>
                <span className="text-ink">{item.hit1.toFixed(1)}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-paper-deep">
                <div
                  className={`h-full rounded-full transition-all duration-700 ${item.accent}`}
                  style={{ width: `${item.hit1}%` }}
                />
              </div>
            </div>
            <div>
              <div className="mb-1.5 flex justify-between font-mono text-[11px]">
                <span className="text-ink-muted">Hit @ 5</span>
                <span className="text-ink">{item.hit5.toFixed(1)}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-paper-deep">
                <div
                  className={`h-full rounded-full opacity-75 transition-all duration-700 ${item.accent}`}
                  style={{ width: `${item.hit5}%` }}
                />
              </div>
            </div>
          </div>

          <div className="mt-6 flex items-baseline justify-between border-t border-rule pt-4">
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-ink-soft">
              MRR Score
            </span>
            <span className={`font-mono text-2xl font-medium ${item.textAccent}`}>
              {item.mrr.toFixed(4)}
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}
