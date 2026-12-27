"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  FileText,
  FileUp,
  GitCompare,
  KeyRound,
  Loader2,
  MessageSquareText,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { PaperLibrary } from "@/components/PaperLibrary";
import { AskPanel } from "@/components/AskPanel";
import { ComparePanel } from "@/components/ComparePanel";
import { ApiKeyModal } from "@/components/ApiKeyModal";
import { checkHealth, uploadPaper } from "@/lib/api";
import type { StoredPaper } from "@/lib/types";

const STORAGE_KEY = "researchlens.papers.v1";

export function DashboardClient() {
  const searchParams = useSearchParams();
  const initialTab =
    searchParams.get("tab") === "compare" ? "compare" : "ask";

  const [tab, setTab] = useState<"ask" | "compare">(initialTab);
  const [papers, setPapers] = useState<StoredPaper[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [backendOnline, setBackendOnline] = useState<boolean | null>(null);
  const [hydrated, setHydrated] = useState(false);

  // BYOK Gemini API key — strictly in React memory (never persisted to storage)
  const [geminiKey, setGeminiKey] = useState("");
  const [keyModalOpen, setKeyModalOpen] = useState(false);

  // Mobile slide-over drawer for paper corpus & inline quick uploader
  const [mobileCorpusOpen, setMobileCorpusOpen] = useState(false);
  const mobileFileInputRef = useRef<HTMLInputElement>(null);
  const [mobileUploading, setMobileUploading] = useState(false);
  const [mobileUploadError, setMobileUploadError] = useState<string | null>(null);

  async function handleMobileQuickUpload(file: File | undefined) {
    if (!file) return;
    setMobileUploadError(null);
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      setMobileUploadError("Only PDF files are supported.");
      return;
    }
    setMobileUploading(true);
    try {
      const res = await uploadPaper(file, {
        strategy: "recursive",
        chunk_size: 500,
        overlap: 50,
        parser: "hybrid",
      });
      handlePaperUploaded({
        paper_id: res.paper_id,
        filename: res.filename,
        total_pages: res.total_pages,
        chunking_method: res.chunking_method,
        parser: res.parser ?? "hybrid",
        chunk_count: res.chunk_count,
        chunk_size: res.chunk_size,
        overlap: res.overlap,
        uploaded_at: new Date().toISOString(),
      });
    } catch (err) {
      setMobileUploadError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setMobileUploading(false);
      if (mobileFileInputRef.current) mobileFileInputRef.current.value = "";
    }
  }

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as StoredPaper[];
        if (Array.isArray(parsed)) {
          setPapers(parsed);
        }
      }
    } catch {
      // Ignore corrupt localStorage entries
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(papers));
    } catch {
      // Ignore storage quota issues
    }
  }, [papers, hydrated]);

  useEffect(() => {
    let active = true;
    checkHealth().then((ok) => {
      if (active) setBackendOnline(ok);
    });
    return () => {
      active = false;
    };
  }, []);

  function handlePaperUploaded(paper: StoredPaper) {
    setPapers((prev) => [paper, ...prev]);
    setSelectedIds((prev) =>
      prev.includes(paper.paper_id) ? prev : [...prev, paper.paper_id]
    );
  }

  function handleToggleSelect(paperId: string) {
    setSelectedIds((prev) =>
      prev.includes(paperId)
        ? prev.filter((id) => id !== paperId)
        : [...prev, paperId]
    );
  }

  function handleRemovePaper(paperId: string) {
    setPapers((prev) => prev.filter((p) => p.paper_id !== paperId));
    setSelectedIds((prev) => prev.filter((id) => id !== paperId));
  }

  function handleClearLibrary() {
    setPapers([]);
    setSelectedIds([]);
  }

  return (
    <div className="flex min-h-screen w-full flex-col overflow-x-hidden bg-white text-ink">
      <Navbar variant="dashboard" />

      <div className="mx-auto grid w-full max-w-[1600px] flex-1 grid-cols-1 lg:grid-cols-[310px_1fr]">
        {/* Desktop sidebar */}
        <div className="hidden border-r border-rule lg:block">
          <PaperLibrary
            papers={papers}
            selectedIds={selectedIds}
            backendOnline={backendOnline}
            onToggleSelect={handleToggleSelect}
            onSelectAll={() => setSelectedIds(papers.map((p) => p.paper_id))}
            onClearSelection={() => setSelectedIds([])}
            onPaperUploaded={handlePaperUploaded}
            onRemovePaper={handleRemovePaper}
            onClearLibrary={handleClearLibrary}
          />
        </div>

        {/* Mobile slide-over corpus drawer */}
        {mobileCorpusOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-ink/35 backdrop-blur-sm"
              onClick={() => setMobileCorpusOpen(false)}
              aria-hidden="true"
            />
            <div className="relative z-10 h-full w-[min(86vw,320px)] border-r border-rule bg-[#FAF9F6] shadow-2xl">
              <PaperLibrary
                papers={papers}
                selectedIds={selectedIds}
                backendOnline={backendOnline}
                onToggleSelect={handleToggleSelect}
                onSelectAll={() => setSelectedIds(papers.map((p) => p.paper_id))}
                onClearSelection={() => setSelectedIds([])}
                onPaperUploaded={handlePaperUploaded}
                onRemovePaper={handleRemovePaper}
                onClearLibrary={handleClearLibrary}
                onCloseMobile={() => setMobileCorpusOpen(false)}
              />
            </div>
          </div>
        )}

        <main className="flex w-full min-w-0 flex-col overflow-x-hidden bg-[#FCFCFA]">
          {/* Single-line crisp tab bar + API key button + mobile corpus trigger */}
          <div className="flex w-full min-w-0 items-center justify-between gap-1.5 border-b border-rule bg-white px-3 py-2 sm:gap-2 sm:px-6 sm:py-2.5">
            <div className="flex min-w-0 items-center gap-1 sm:gap-1.5">
              <button
                type="button"
                onClick={() => setMobileCorpusOpen(true)}
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-rule-strong bg-white px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap text-ink sm:gap-1.5 sm:text-[11.5px] lg:hidden"
                aria-label="Open papers panel"
              >
                <FileText className="h-3.5 w-3.5 text-forest" />
                <span>{papers.length}</span>
              </button>

              <button
                type="button"
                onClick={() => setTab("ask")}
                className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap transition-colors sm:gap-1.5 sm:px-3.5 sm:text-xs ${
                  tab === "ask"
                    ? "bg-ink text-white"
                    : "text-ink-muted hover:bg-paper-deep hover:text-ink"
                }`}
              >
                <MessageSquareText className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Grounded</span> Q&amp;A
              </button>
              <button
                type="button"
                onClick={() => setTab("compare")}
                className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap transition-colors sm:gap-1.5 sm:px-3.5 sm:text-xs ${
                  tab === "compare"
                    ? "bg-ink text-white"
                    : "text-ink-muted hover:bg-paper-deep hover:text-ink"
                }`}
              >
                <GitCompare className="h-3.5 w-3.5" />
                Compare
              </button>
            </div>

            <button
              type="button"
              onClick={() => setKeyModalOpen(true)}
              className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap transition-colors sm:gap-1.5 sm:px-3.5 sm:text-xs ${
                geminiKey
                  ? "border-forest/30 bg-forest-tint text-forest"
                  : "border-rule-strong bg-white text-ink-muted hover:border-ink hover:text-ink"
              }`}
              aria-label="Configure Gemini API key"
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span className="sm:hidden">{geminiKey ? "Key ✓" : "Key"}</span>
              <span className="hidden sm:inline">
                {geminiKey ? "Gemini Key Set" : "Gemini API Key"}
              </span>
            </button>
          </div>

          {backendOnline === false && (
            <div className="border-b border-signal/20 bg-signal-tint px-6 py-2 text-center text-xs text-signal">
              Backend offline — start FastAPI on{" "}
              <code className="font-mono">127.0.0.1:8000</code> to upload PDFs
              and run queries.
            </div>
          )}

          {/* Active workspace view */}
          <div className="flex-1 p-4 sm:p-6 md:p-8">
            {/* Front-and-center quick PDF upload bar on mobile/tablet */}
            <div className="mb-4 lg:hidden">
              <input
                ref={mobileFileInputRef}
                type="file"
                accept=".pdf,application/pdf"
                className="hidden"
                onChange={(e) => handleMobileQuickUpload(e.target.files?.[0])}
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={mobileUploading}
                  onClick={() => mobileFileInputRef.current?.click()}
                  className="flex flex-1 items-center justify-center gap-2 rounded-2xl border border-dashed border-forest/50 bg-forest-tint/45 px-4 py-2.5 text-xs font-medium text-forest transition-colors hover:bg-forest-tint disabled:opacity-60"
                >
                  {mobileUploading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Indexing PDF...
                    </>
                  ) : (
                    <>
                      <FileUp className="h-4 w-4" />
                      Upload PDF
                    </>
                  )}
                </button>
                {papers.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setMobileCorpusOpen(true)}
                    className="shrink-0 rounded-2xl border border-rule-strong bg-white px-3.5 py-2.5 text-xs font-medium text-ink-muted hover:border-ink hover:text-ink"
                  >
                    Manage ({papers.length})
                  </button>
                )}
              </div>
              {mobileUploadError && (
                <p className="mt-2 rounded-xl bg-signal-tint px-3 py-1.5 text-[11.5px] text-signal">
                  {mobileUploadError}
                </p>
              )}
            </div>

            {tab === "ask" ? (
              <AskPanel
                papers={papers}
                selectedIds={selectedIds}
                geminiKey={geminiKey}
                onRequestApiKey={() => setKeyModalOpen(true)}
              />
            ) : (
              <ComparePanel
                papers={papers}
                selectedIds={selectedIds}
                geminiKey={geminiKey}
                onRequestApiKey={() => setKeyModalOpen(true)}
              />
            )}
          </div>
        </main>
      </div>

      <ApiKeyModal
        open={keyModalOpen}
        currentKey={geminiKey}
        onSave={setGeminiKey}
        onClear={() => setGeminiKey("")}
        onClose={() => setKeyModalOpen(false)}
      />
    </div>
  );
}
