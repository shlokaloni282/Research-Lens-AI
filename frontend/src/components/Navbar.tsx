"use client";

import { useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { BrandMark } from "./BrandMark";

export function Navbar({ variant = "landing" }: { variant?: "landing" | "dashboard" }) {
  const [menuOpen, setMenuOpen] = useState(false);

  if (variant === "dashboard") {
    return (
      <header className="sticky top-0 z-40 border-b border-rule bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-[1600px] items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/" className="flex shrink-0 items-center gap-2">
            <BrandMark className="h-5 w-5 text-ink" />
            <span className="text-[14.5px] font-medium tracking-[-0.01em] text-ink">
              ResearchLens
            </span>
          </Link>

          <span className="hidden font-mono text-[10px] uppercase tracking-[0.14em] text-ink-soft lg:block">
            Grounded Synthesis &amp; Provenance Lab
          </span>

          <Link
            href="/"
            className="rounded-full border border-rule-strong px-3.5 py-1.5 text-xs font-medium text-ink-muted transition-colors hover:border-ink hover:text-ink"
          >
            Overview
          </Link>
        </div>
      </header>
    );
  }

  return (
    <header className="fixed inset-x-0 top-0 z-40 border-b border-rule/60 bg-white/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1320px] items-center justify-between px-4 sm:px-6 md:grid md:grid-cols-3 md:px-10">
        {/* Left nav (desktop) */}
        <nav className="hidden items-center gap-6 md:flex">
          <a
            href="#ideation"
            className="text-[13.5px] font-normal text-ink transition-colors hover:text-forest"
          >
            Why
          </a>
          <a
            href="#flow"
            className="text-[13.5px] font-normal text-ink transition-colors hover:text-forest"
          >
            How it works
          </a>
          <a
            href="#compare"
            className="text-[13.5px] font-normal text-ink transition-colors hover:text-forest"
          >
            Compare
          </a>
        </nav>

        {/* Brand mark (left on mobile, centered on desktop) */}
        <Link
          href="/"
          className="flex items-center gap-2 text-ink md:justify-center"
        >
          <BrandMark className="h-5 w-5 shrink-0 text-ink" />
          <span className="text-[13.5px] font-normal uppercase tracking-[0.14em] whitespace-nowrap sm:text-[14px]">
            ResearchLens
          </span>
        </Link>

        {/* Right nav */}
        <div className="flex items-center justify-end gap-2.5 sm:gap-4">
          <a
            href="#benchmarks"
            className="hidden text-[13.5px] font-normal text-ink transition-colors hover:text-forest lg:inline"
          >
            Benchmarks
          </a>
          <Link
            href="/dashboard"
            className="rounded-full bg-ink px-4 py-1.5 text-[12.5px] font-normal whitespace-nowrap text-white transition-colors hover:bg-forest sm:text-[13px]"
          >
            Open Lab
          </Link>
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            className="rounded-full border border-rule p-1.5 text-ink transition-colors hover:bg-paper-deep md:hidden"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
          >
            {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile slide-down nav menu */}
      {menuOpen && (
        <nav className="border-t border-rule bg-white/95 px-5 py-4 backdrop-blur-md md:hidden">
          <div className="flex flex-col gap-1">
            {[
              { href: "#ideation", label: "01 · Why ResearchLens" },
              { href: "#flow", label: "02 · How It Works" },
              { href: "#pipeline", label: "03 · Live Provenance Demo" },
              { href: "#compare", label: "04 · Compare Matrix" },
              { href: "#benchmarks", label: "05 · Benchmarks" },
            ].map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className="rounded-xl px-3 py-2.5 text-sm text-ink transition-colors hover:bg-paper-deep"
              >
                {item.label}
              </a>
            ))}
          </div>
        </nav>
      )}
    </header>
  );
}
