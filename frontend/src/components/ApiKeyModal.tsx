"use client";

import { useState } from "react";
import { Eye, EyeOff, KeyRound, Lock, ShieldCheck, Trash2, X } from "lucide-react";

interface ApiKeyModalProps {
  open: boolean;
  currentKey: string;
  onSave: (key: string) => void;
  onClear: () => void;
  onClose: () => void;
}

export function ApiKeyModal({
  open,
  currentKey,
  onSave,
  onClear,
  onClose,
}: ApiKeyModalProps) {
  const [draft, setDraft] = useState(currentKey);
  const [reveal, setReveal] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned) {
      setError("Enter a valid Gemini API key or clear the existing key.");
      return;
    }
    if (cleaned.length < 20 || /\s/.test(cleaned)) {
      setError("That does not look like a valid Gemini API key.");
      return;
    }
    setError(null);
    onSave(cleaned);
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/35 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="api-key-title"
    >
      <div className="w-full max-w-md rounded-3xl border border-rule bg-white p-6 shadow-[0_24px_64px_-24px_rgba(17,19,18,0.28)] sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-forest-tint text-forest">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="api-key-title"
                className="text-base font-medium text-ink"
              >
                Gemini API Key
              </h2>
              <p className="text-xs text-ink-soft">
                Memory-only · Gemini keys only
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-ink-soft transition-colors hover:bg-paper-deep hover:text-ink"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="gemini-key-input"
              className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.12em] text-ink-soft"
            >
              Your Google AI Studio Key
            </label>
            <div className="relative flex items-center">
              <input
                id="gemini-key-input"
                type={reveal ? "text" : "password"}
                autoComplete="off"
                spellCheck={false}
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="AIza..."
                className="w-full rounded-2xl border border-rule-strong bg-paper-deep/50 py-2.5 pr-11 pl-3.5 font-mono text-xs text-ink outline-none transition-colors focus:border-forest focus:bg-white"
              />
              <button
                type="button"
                onClick={() => setReveal((v) => !v)}
                className="absolute right-2.5 rounded-full p-1.5 text-ink-soft hover:text-ink"
                aria-label={reveal ? "Hide key" : "Show key"}
              >
                {reveal ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
            {error && (
              <p className="mt-1.5 text-xs text-signal">{error}</p>
            )}
          </div>

          {/* Security guarantees */}
          <div className="space-y-2 rounded-2xl border border-rule bg-[#F5FAF8] p-3.5 text-[11.5px] text-ink-muted">
            <div className="flex items-start gap-2">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-forest" />
              <span>
                Kept strictly in browser memory — never saved to{" "}
                <code className="font-mono text-[10.5px]">localStorage</code> or
                cookies. Wiped instantly when you close the tab.
              </span>
            </div>
            <div className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-forest" />
              <span>
                Sent exclusively via the{" "}
                <code className="font-mono text-[10.5px]">X-Gemini-Api-Key</code>{" "}
                header and forwarded to Google via{" "}
                <code className="font-mono text-[10.5px]">x-goog-api-key</code>{" "}
                — never in URLs or logs.
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            {currentKey ? (
              <button
                type="button"
                onClick={() => {
                  onClear();
                  setDraft("");
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-xs text-signal transition-colors hover:bg-signal-tint"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove key
              </button>
            ) : (
              <a
                href="https://aistudio.google.com/app/apikey"
                target="_blank"
                rel="noreferrer"
                className="text-xs text-forest hover:underline"
              >
                Get a Gemini key →
              </a>
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-full border border-rule-strong px-4 py-2 text-xs text-ink-muted hover:border-ink hover:text-ink"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-full bg-ink px-5 py-2 text-xs font-medium text-white transition-colors hover:bg-forest"
              >
                Use for session
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
