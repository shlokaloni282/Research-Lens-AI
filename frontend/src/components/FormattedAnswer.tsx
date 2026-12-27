"use client";

import React from "react";

/**
 * Lightweight, zero-dependency, XSS-safe renderer for grounded LLM answers.
 * Handles inline citations ([Paper: file, Page: N]), **bold**, *italic*,
 * inline `code`, raw $math$ tokens (rendered cleanly without dollar signs),
 * and bullet/numbered lists (including inline "* " bullets from Gemini).
 */

const INLINE_TOKEN_RE =
  /(\[Paper:[^\]]+\]|\*\*[^*]+\*\*|`[^`]+`|\$[^$\n]+\$|\*[^*\s][^*]*\*)/g;

function renderMathText(raw: string): string {
  // Strip outer $...$ and gently clean common LaTeX subscripts/commands
  return raw
    .slice(1, -1)
    .replace(/\\(?:text|mathrm|mathbf|mathit)\{([^}]+)\}/g, "$1")
    .replace(/\\([a-zA-Z]+)/g, "$1")
    .replace(/\{([^}]+)\}/g, "$1");
}

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const parts = text.split(INLINE_TOKEN_RE);
  return parts.map((part, i) => {
    const key = `${keyPrefix}-${i}`;
    if (!part) return null;

    if (part.startsWith("[Paper:") && part.endsWith("]")) {
      const inner = part.slice(7, -1).trim();
      const pageMatches = Array.from(inner.matchAll(/Page:\s*(\d+)/gi)).map(
        (m) => `P.${m[1]}`
      );
      const label =
        pageMatches.length > 0
          ? pageMatches.join(", ")
          : inner.replace(/[,\s]+$/, "").slice(0, 18);
      return (
        <span
          key={key}
          title={inner}
          className="mx-0.5 inline-flex items-center rounded-full border border-forest/25 bg-forest-tint/70 px-2 py-0.5 align-baseline font-mono text-[10px] font-medium text-forest whitespace-nowrap"
        >
          {label}
        </span>
      );
    }

    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={key} className="font-semibold text-ink">
          {renderInline(part.slice(2, -2), `${key}-b`)}
        </strong>
      );
    }

    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={key}
          className="rounded bg-paper-deep px-1.5 py-0.5 font-mono text-[0.86em] text-ink"
        >
          {part.slice(1, -1)}
        </code>
      );
    }

    if (part.startsWith("$") && part.endsWith("$") && part.length > 2) {
      return (
        <span
          key={key}
          className="rounded bg-paper-deep/80 px-1 py-0.5 font-mono text-[0.9em] text-ink"
        >
          {renderMathText(part)}
        </span>
      );
    }

    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <em key={key} className="italic text-ink">
          {part.slice(1, -1)}
        </em>
      );
    }

    return <React.Fragment key={key}>{part}</React.Fragment>;
  });
}

function normalizeAnswerLines(text: string): string[] {
  // Split inline bullets like "here is what it means: * **Point 1**"
  // into separate lines while preserving normal emphasis (*word*).
  const expanded = text
    .replace(/\r\n/g, "\n")
    .replace(/(^|\s)\*\s+(?=\*\*|[A-Z])/g, "$1\n* ")
    .replace(/:\s+-\s+(?=\*\*|[A-Z])/g, ":\n- ")
    .replace(/([.!?])\s+(\d+)\.\s+(?=\*\*|[A-Z])/g, "$1\n$2. ");
  return expanded.split("\n");
}

interface Block {
  type: "paragraph" | "ul" | "ol" | "heading";
  items: string[];
}

function parseBlocks(text: string): Block[] {
  const lines = normalizeAnswerLines(text);
  const blocks: Block[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (/^#{1,4}\s+/.test(line)) {
      blocks.push({ type: "heading", items: [line.replace(/^#{1,4}\s+/, "")] });
      continue;
    }

    if (/^[-*•]\s+/.test(line)) {
      const content = line.replace(/^[-*•]\s+/, "");
      const last = blocks[blocks.length - 1];
      if (last && last.type === "ul") {
        last.items.push(content);
      } else {
        blocks.push({ type: "ul", items: [content] });
      }
      continue;
    }

    if (/^\d+\.\s+/.test(line)) {
      const content = line.replace(/^\d+\.\s+/, "");
      const last = blocks[blocks.length - 1];
      if (last && last.type === "ol") {
        last.items.push(content);
      } else {
        blocks.push({ type: "ol", items: [content] });
      }
      continue;
    }

    blocks.push({ type: "paragraph", items: [line] });
  }

  return blocks;
}

export function FormattedAnswer({ text }: { text: string }) {
  const blocks = parseBlocks(text);

  return (
    <div className="space-y-3 text-[15px] font-light leading-[1.7] text-ink sm:text-[15.5px]">
      {blocks.map((block, bIdx) => {
        if (block.type === "heading") {
          return (
            <h4
              key={`h-${bIdx}`}
              className="pt-1 text-sm font-semibold tracking-[-0.01em] text-ink"
            >
              {renderInline(block.items[0], `h-${bIdx}`)}
            </h4>
          );
        }

        if (block.type === "ul") {
          return (
            <ul key={`ul-${bIdx}`} className="space-y-2.5 pl-1">
              {block.items.map((item, iIdx) => (
                <li key={`li-${bIdx}-${iIdx}`} className="flex items-start gap-2.5">
                  <span className="mt-[0.62rem] h-1.5 w-1.5 shrink-0 rounded-full bg-forest" />
                  <span className="min-w-0 flex-1">
                    {renderInline(item, `ul-${bIdx}-${iIdx}`)}
                  </span>
                </li>
              ))}
            </ul>
          );
        }

        if (block.type === "ol") {
          return (
            <ol key={`ol-${bIdx}`} className="space-y-2.5 pl-1">
              {block.items.map((item, iIdx) => (
                <li key={`oli-${bIdx}-${iIdx}`} className="flex items-start gap-2.5">
                  <span className="mt-0.5 font-mono text-[11px] font-medium text-forest">
                    {iIdx + 1}.
                  </span>
                  <span className="min-w-0 flex-1">
                    {renderInline(item, `ol-${bIdx}-${iIdx}`)}
                  </span>
                </li>
              ))}
            </ol>
          );
        }

        return (
          <p key={`p-${bIdx}`}>
            {renderInline(block.items[0], `p-${bIdx}`)}
          </p>
        );
      })}
    </div>
  );
}
