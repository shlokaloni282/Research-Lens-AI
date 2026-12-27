import Link from "next/link";
import { ArrowRight, BookOpen, Eye, GitCompare, ShieldAlert } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Reveal } from "@/components/Reveal";
import {
  BenchmarkBars,
  HowItWorksFlow,
  LiveQueryPreview,
} from "@/components/LandingShowcase";

const IDEATION_CARDS = [
  {
    title: "Dense papers hide key facts",
    body: "Multi-column layouts, figures, and footnotes make finding exact experimental numbers across 40-page PDFs painfully slow.",
    icon: BookOpen,
    tint: "bg-forest-tint text-forest",
  },
  {
    title: "Generic AI invents citations",
    body: "Standard chat wrappers paraphrase confidently, blend findings from unrelated studies, and point to pages that do not exist.",
    icon: ShieldAlert,
    tint: "bg-signal-tint text-signal",
  },
  {
    title: "Comparison lacks structure",
    body: "Researchers spend hours manually building spreadsheets of methodology, datasets, sample sizes, metrics, and limitations.",
    icon: GitCompare,
    tint: "bg-sky-soft text-[#2E5E7E]",
  },
  {
    title: "Our answer: verifiable RAG",
    body: "Every statement is tied to an exact retrieved chunk, every unverified claim is dropped, and missing evidence triggers abstention.",
    icon: Eye,
    tint: "bg-amber-soft text-[#946416]",
  },
];

const COMPARISON_FIELDS = [
  { name: "Methodology", desc: "Design, model, or circuit setup", tint: "bg-forest-tint text-forest" },
  { name: "Dataset", desc: "Named benchmarks & corpora", tint: "bg-sky-soft text-[#2E5E7E]" },
  { name: "Sample Size", desc: "Subjects, trials, or bit streams", tint: "bg-amber-soft text-[#946416]" },
  { name: "Eval Metrics", desc: "Statistical tests & criteria", tint: "bg-lavender-soft text-[#5A4B8A]" },
  { name: "Reported Results", desc: "Measured & observed outcomes", tint: "bg-signal-tint text-signal" },
  { name: "Limitations", desc: "Biases & failure modes", tint: "bg-paper-deep text-ink-muted" },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-white text-ink">
      <Navbar variant="landing" />

      {/* HERO — 3-column safe layout on desktop, tight balanced composition on mobile */}
      <section className="hero-wash relative overflow-hidden border-b border-rule px-5 pt-20 pb-10 sm:px-6 md:pt-32 md:pb-24">
        <div className="mx-auto grid max-w-[1400px] items-center gap-10 lg:grid-cols-[220px_minmax(0,1fr)_220px] xl:grid-cols-[260px_minmax(0,1fr)_260px]">
          {/* Left illustration column (desktop) */}
          <div className="hidden flex-col items-center justify-between gap-16 lg:flex">
            <img
              src="/images/spot-lens.jpg"
              alt="Watercolor scientific magnifying lens"
              className="float-slow w-44 select-none mix-blend-multiply xl:w-52"
            />
            <img
              src="/images/spot-journal.jpg"
              alt="Watercolor open research journal"
              className="float-slow-delay w-44 select-none mix-blend-multiply xl:w-52"
            />
          </div>

          {/* Center text safe zone — 100% clear white backdrop */}
          <div className="relative z-10 mx-auto w-full max-w-3xl text-center">
            {/* Mobile top lockup: lens · badge · prism (zero wasted whitespace) */}
            <div className="mb-5 flex items-center justify-center gap-2 sm:gap-4 lg:mb-7">
              <img
                src="/images/spot-lens.jpg"
                alt=""
                aria-hidden="true"
                className="float-slow w-14 shrink-0 -rotate-6 select-none mix-blend-multiply sm:w-16 lg:hidden"
              />
              <div className="inline-flex items-center gap-1.5 rounded-full border border-rule bg-white px-3 py-1.5 shadow-[0_2px_12px_rgba(17,19,18,0.04)] sm:gap-2 sm:px-3.5">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-forest" />
                <span className="font-mono text-[9px] uppercase tracking-[0.1em] whitespace-nowrap text-ink-muted sm:text-[10.5px] sm:tracking-[0.13em]">
                  Verifiable RAG · Papers
                </span>
              </div>
              <img
                src="/images/spot-prism.jpg"
                alt=""
                aria-hidden="true"
                className="float-slow-alt w-14 shrink-0 rotate-6 select-none mix-blend-multiply sm:w-16 lg:hidden"
              />
            </div>

            <h1 className="text-[2.1rem] font-light leading-[1.1] tracking-[-0.03em] text-ink sm:text-[3.4rem] xl:text-[4.25rem]">
              ResearchLens turns dense papers into{" "}
              <span className="text-forest">verified answers</span>
            </h1>

            <p className="mx-auto mt-4 max-w-xl text-[0.95rem] font-light leading-[1.6] text-ink-muted sm:mt-6 sm:text-[1.2rem]">
              Upload scientific PDFs, trace every claim to its exact page, and
              compare studies side by side—without hallucination or guesswork.
            </p>

            <div className="mx-auto mt-6 flex w-full max-w-sm flex-col items-stretch justify-center gap-2.5 sm:mt-9 sm:max-w-none sm:flex-row sm:items-center sm:gap-3">
              <Link
                href="/dashboard"
                className="inline-flex items-center justify-center gap-2 rounded-full bg-ink px-7 py-3 text-[14px] font-normal text-white shadow-sm transition-all hover:-translate-y-0.5 hover:bg-forest"
              >
                Open Research Lab
                <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href="#flow"
                className="inline-flex items-center justify-center rounded-full border border-rule-strong bg-white px-6 py-3 text-[14px] font-normal text-ink transition-all hover:-translate-y-0.5 hover:border-ink"
              >
                See how it works
              </a>
            </div>

            {/* Mobile bottom pair — compact & visible inside first viewport */}
            <div className="mx-auto mt-5 flex max-w-[260px] items-center justify-between lg:hidden">
              <img
                src="/images/spot-journal.jpg"
                alt=""
                aria-hidden="true"
                className="float-slow-delay w-20 -rotate-3 select-none mix-blend-multiply sm:w-24"
              />
              <img
                src="/images/spot-microscope.jpg"
                alt=""
                aria-hidden="true"
                className="float-slow w-20 rotate-3 select-none mix-blend-multiply sm:w-24"
              />
            </div>

            {/* Compact single-line trust strip on desktop, clean 2x2 grid on mobile */}
            <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-2 border-t border-rule pt-5 font-mono text-[10.5px] text-ink-soft sm:flex sm:flex-nowrap sm:items-center sm:justify-center sm:gap-x-5 sm:whitespace-nowrap sm:text-[11px] lg:mt-12 lg:gap-x-6 lg:pt-7">
              <span>01 · Provenance</span>
              <span>02 · 3 Chunkers</span>
              <span>03 · 6-Field Matrix</span>
              <span>04 · Abstention</span>
            </div>
          </div>

          {/* Right illustration column (desktop) */}
          <div className="hidden flex-col items-center justify-between gap-16 lg:flex">
            <img
              src="/images/spot-prism.jpg"
              alt="Watercolor glass optical prism"
              className="float-slow-alt w-44 select-none mix-blend-multiply xl:w-52"
            />
            <img
              src="/images/spot-microscope.jpg"
              alt="Watercolor vintage microscope"
              className="float-slow w-40 select-none mix-blend-multiply xl:w-48"
            />
          </div>
        </div>
      </section>

      {/* SECTION 01 — IDEATION & WHY */}
      <section id="ideation" className="border-b border-rule bg-[#FAF9F6] px-5 py-16 sm:px-6 md:py-24">
        <div className="mx-auto max-w-[1180px]">
          <Reveal className="mb-14 max-w-2xl">
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-signal">
              01 / Ideation &amp; Problem
            </p>
            <h2 className="mt-3 text-3xl font-light tracking-[-0.025em] text-ink sm:text-4xl">
              Why we built a research assistant that refuses to bluff.
            </h2>
            <p className="mt-4 text-[15px] font-light leading-[1.7] text-ink-muted">
              Most LLM PDF tools optimize for sounding fluent. In scientific
              work, fluency without provenance is dangerous. ResearchLens flips
              the priority: traceability first, synthesis second.
            </p>
          </Reveal>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {IDEATION_CARDS.map((card, idx) => {
              const Icon = card.icon;
              return (
                <Reveal key={card.title} delay={idx * 70}>
                  <div className="h-full rounded-3xl border border-rule bg-white p-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_14px_36px_-22px_rgba(17,19,18,0.16)]">
                    <div
                      className={`inline-flex h-10 w-10 items-center justify-center rounded-2xl ${card.tint}`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="mt-5 text-[16px] font-medium text-ink">
                      {card.title}
                    </h3>
                    <p className="mt-2 text-[13px] font-light leading-relaxed text-ink-muted">
                      {card.body}
                    </p>
                  </div>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>

      {/* SECTION 02 — HOW IT WORKS (INTERACTIVE 5-STEP FLOW) */}
      <section id="flow" className="border-b border-rule bg-white px-5 py-16 sm:px-6 md:py-24">
        <div className="mx-auto max-w-[1180px]">
          <Reveal className="mb-12 flex flex-col justify-between gap-5 md:flex-row md:items-end">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-forest">
                02 / How It Works &amp; Flow
              </p>
              <h2 className="mt-3 text-3xl font-light tracking-[-0.025em] text-ink sm:text-4xl">
                From raw PDF to verified citation in five steps.
              </h2>
            </div>
            <p className="max-w-sm text-xs font-light leading-relaxed text-ink-muted">
              Select any stage below to inspect the exact backend component and
              safety check running at that step.
            </p>
          </Reveal>

          <Reveal delay={80}>
            <HowItWorksFlow />
          </Reveal>
        </div>
      </section>

      {/* SECTION 03 — LIVE GROUNDED Q&A PREVIEW */}
      <section
        id="pipeline"
        className="border-b border-rule bg-[#F5FAF8] px-5 py-16 sm:px-6 md:py-24"
      >
        <div className="mx-auto max-w-[1180px]">
          <Reveal className="mb-12 text-center">
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-forest">
              03 / Strict Provenance
            </p>
            <h2 className="mt-3 text-3xl font-light tracking-[-0.025em] text-ink sm:text-4xl">
              Every sentence backed by a page.
              <br />
              Or it abstains cleanly.
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-sm font-light leading-relaxed text-ink-muted">
              Try three benchmark questions from{" "}
              <span className="font-mono text-xs text-ink">rng_paper.pdf</span>{" "}
              to see verified inline provenance and abstention handling.
            </p>
          </Reveal>

          <Reveal delay={80}>
            <LiveQueryPreview />
          </Reveal>
        </div>
      </section>

      {/* SECTION 04 — MULTI-PAPER COMPARISON */}
      <section id="compare" className="border-b border-rule bg-white px-5 py-16 sm:px-6 md:py-24">
        <div className="mx-auto max-w-[1180px]">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <Reveal className="lg:col-span-5">
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-signal">
                04 / Cross-Paper Matrix
              </p>
              <h2 className="mt-3 text-3xl font-light tracking-[-0.025em] text-ink sm:text-4xl">
                Compare studies across six structured fields.
              </h2>
              <p className="mt-4 text-sm font-light leading-[1.7] text-ink-muted">
                Per-paper retrieval gives every selected PDF balanced coverage
                before Gemini extracts verbatim claims. Any excerpt that fails
                word-for-word verification against its source chunk is rejected
                before display—and logged in the audit trace.
              </p>
              <Link
                href="/dashboard?tab=compare"
                className="mt-7 inline-flex items-center gap-2 rounded-full border border-rule-strong px-5 py-2.5 text-xs font-medium text-ink transition-all hover:-translate-y-0.5 hover:border-ink"
              >
                Launch Compare Matrix
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Reveal>

            <div className="lg:col-span-7">
              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3">
                {COMPARISON_FIELDS.map((field, idx) => (
                  <Reveal key={field.name} delay={idx * 55}>
                    <div className="h-full rounded-3xl border border-rule bg-[#FCFCFA] p-5 transition-all duration-300 hover:-translate-y-1 hover:bg-white hover:shadow-[0_12px_28px_-18px_rgba(17,19,18,0.14)]">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 font-mono text-[10px] ${field.tint}`}
                      >
                        F.0{idx + 1}
                      </span>
                      <p className="mt-4 text-[15px] font-medium text-ink">
                        {field.name}
                      </p>
                      <p className="mt-1 text-[11.5px] font-light text-ink-soft">
                        {field.desc}
                      </p>
                    </div>
                  </Reveal>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 05 — BENCHMARKS */}
      <section
        id="benchmarks"
        className="border-b border-rule bg-[#F6F7FB] px-5 py-16 sm:px-6 md:py-24"
      >
        <div className="mx-auto max-w-[1180px]">
          <Reveal className="mb-12 flex flex-col items-center justify-between gap-4 text-center md:flex-row md:text-left">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#2E5E7E]">
                05 / Evaluation Benchmarks
              </p>
              <h2 className="mt-2 text-3xl font-light tracking-[-0.025em] text-ink sm:text-4xl">
                Three chunkers, measured honestly.
              </h2>
            </div>
            <p className="max-w-sm text-xs font-light leading-relaxed text-ink-muted">
              Evaluated on{" "}
              <span className="font-mono text-ink">rng_paper.pdf</span> using
              8 factoid queries and 2 unanswerable controls via{" "}
              <span className="font-mono text-ink">all-MiniLM-L6-v2</span>.
            </p>
          </Reveal>

          <Reveal delay={80}>
            <BenchmarkBars />
          </Reveal>
        </div>
      </section>

      {/* DARK EDITORIAL FOOTER CTA */}
      <footer className="bg-ink px-6 pt-16 pb-7 text-white">
        <div className="mx-auto flex max-w-[1180px] flex-col items-center justify-between gap-8 text-center md:flex-row md:text-left">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-white/50">
              ResearchLens AI · FastAPI + Gemini + Next.js
            </p>
            <h2 className="mt-3 text-3xl font-light tracking-[-0.02em] text-white">
              Ready to analyze your papers with confidence?
            </h2>
          </div>
          <Link
            href="/dashboard"
            className="inline-flex shrink-0 items-center gap-2 rounded-full bg-white px-7 py-3 text-sm font-medium text-ink transition-all hover:-translate-y-0.5 hover:bg-forest-tint hover:text-forest"
          >
            Open Research Lab
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        <div className="mx-auto mt-10 flex max-w-[1180px] flex-col items-center justify-between gap-2.5 border-t border-white/10 pt-5 text-center font-mono text-[10px] uppercase tracking-[0.12em] text-white/45 md:mt-12 md:flex-row md:text-left">
          <span>ResearchLens AI v0.1.0</span>
          <span>Built by Shloka Loni</span>
          <span>Strict Provenance · Verbatim Matrix · Abstention</span>
        </div>
      </footer>
    </div>
  );
}
