"use client";

import Link from "next/link";
import { useAuth } from "@/hooks/use-auth";
import { useLanguage } from "@/lib/i18n";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { LanguageToggle } from "@/components/layout/language-toggle";
import {
  BookOpen,
  Sparkles,
  Layers,
  ArrowRight,
  Search,
  Quote,
  Shield,
  FileText,
  BookMarked,
  Clock,
} from "lucide-react";

/* ─────────────── Grid Pattern CSS ─────────────── */
const gridCSS = `
.lp-grid-bg {
  background-size: 36px 36px;
  background-image:
    linear-gradient(to right, rgba(0,0,0,0.04) 1px, transparent 1px),
    linear-gradient(to bottom, rgba(0,0,0,0.04) 1px, transparent 1px);
}
.dark .lp-grid-bg {
  background-image:
    linear-gradient(to right, rgba(255,255,255,0.035) 1px, transparent 1px),
    linear-gradient(to bottom, rgba(255,255,255,0.035) 1px, transparent 1px);
}
`;

export function LandingPage() {
  const { user, isAdmin } = useAuth();
  const { t } = useLanguage();

  return (
    <div className="relative min-h-screen bg-slate-50 dark:bg-[#080d1a] text-slate-800 dark:text-[#dee2f5] antialiased overflow-x-clip font-sans selection:bg-indigo-500/30 selection:text-white transition-colors duration-300">
      {/* Injected styles */}
      <style dangerouslySetInnerHTML={{ __html: gridCSS }} />

      {/* ── Ambient Glow Effects ── */}
      <div className="pointer-events-none fixed top-0 left-1/2 -translate-x-1/2 w-[min(900px,100vw)] h-[550px] bg-[radial-gradient(ellipse_at_top,_rgba(99,102,241,0.12)_0%,_rgba(79,70,229,0.04)_45%,_transparent_75%)] dark:bg-[radial-gradient(ellipse_at_top,_rgba(99,102,241,0.18)_0%,_rgba(79,70,229,0.06)_45%,_transparent_75%)] blur-3xl z-0" />
      <div className="pointer-events-none fixed -top-40 right-[-100px] w-[min(500px,100vw)] h-[500px] bg-[radial-gradient(circle,_rgba(133,130,255,0.05)_0%,_transparent_70%)] dark:bg-[radial-gradient(circle,_rgba(133,130,255,0.08)_0%,_transparent_70%)] blur-2xl z-0" />

      {/* ── Background Grid ── */}
      <div className="fixed inset-0 lp-grid-bg pointer-events-none opacity-80 z-0" />

      {/* ═══════════════════════════════════════════════════
          FLOATING CAPSULE HEADER
      ═══════════════════════════════════════════════════ */}
      <header className="sticky top-3 sm:top-5 z-50 px-3 sm:px-4 w-full">
        <div className="max-w-5xl mx-auto rounded-full bg-white/80 dark:bg-[#161b29]/80 backdrop-blur-xl border border-slate-200/80 dark:border-[#464554]/30 shadow-[0_8px_32px_rgba(0,0,0,0.06)] dark:shadow-[0_8px_32px_rgba(0,0,0,0.5)] px-3 sm:px-4 md:px-6 py-2 sm:py-2.5 flex items-center justify-between gap-2 transition-all duration-300 hover:border-slate-300 dark:hover:border-[#464554]/60">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-1.5 sm:gap-2 group shrink-0">
            <div className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-md shadow-indigo-600/30 shrink-0">
              <BookOpen className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </div>
            <span className="text-sm sm:text-base font-bold tracking-tight text-slate-900 dark:text-[#f8fafc] group-hover:text-indigo-600 dark:group-hover:text-indigo-300 transition-colors whitespace-nowrap">
              {t("brand.name")}
            </span>
          </Link>

          {/* Desktop Nav */}
          <nav className="hidden md:flex items-center gap-4 lg:gap-6">
            <a href="#features" className="text-[13px] font-medium text-slate-600 hover:text-slate-900 dark:text-[#908fa0] dark:hover:text-[#f8fafc] transition-colors whitespace-nowrap">
              {t("landing.capabilities")}
            </a>
            <a href="#how-it-works" className="text-[13px] font-medium text-slate-600 hover:text-slate-900 dark:text-[#908fa0] dark:hover:text-[#f8fafc] transition-colors whitespace-nowrap">
              {t("landing.howItWorks")}
            </a>
          </nav>

          {/* CTA Buttons, Language Toggle & Theme Toggle */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <div className="flex items-center gap-0.5 rounded-full bg-slate-100 dark:bg-[#1a1f2d] border border-slate-200 dark:border-[#464554]/40 p-0.5 shadow-sm shrink-0">
              <LanguageToggle compact className="h-7 rounded-full text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white" />
              <ThemeToggle className="h-7 w-7 rounded-full text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white" />
            </div>

            {user ? (
              <Link
                href="/"
                className="text-xs sm:text-[13px] font-semibold text-white bg-indigo-600 hover:bg-indigo-500 px-3 sm:px-4 py-1.5 sm:py-2 rounded-full shadow-[0_0_20px_rgba(99,102,241,0.35)] flex items-center gap-1 sm:gap-1.5 transition-all whitespace-nowrap shrink-0"
              >
                <span>{t("landing.enterCatalog")}</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="text-xs sm:text-[13px] font-medium text-slate-600 hover:text-slate-900 dark:text-[#908fa0] dark:hover:text-[#f8fafc] px-2 sm:px-3 py-1.5 transition-colors whitespace-nowrap shrink-0"
                >
                  {t("nav.signIn")}
                </Link>
                <Link
                  href="/register"
                  className="text-xs sm:text-[13px] font-semibold text-white bg-gradient-to-r from-[#6366F1] to-[#4F46E5] hover:from-[#7577f8] hover:to-[#5a52f2] px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-full shadow-[0_0_20px_rgba(99,102,241,0.35)] hover:shadow-[0_0_26px_rgba(99,102,241,0.55)] transition-all duration-200 active:scale-[0.98] inline-flex items-center justify-center whitespace-nowrap shrink-0"
                >
                  <span>{t("nav.getStarted")}</span>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* ═══════════════════════════════════════════════════
          HERO SECTION
      ═══════════════════════════════════════════════════ */}
      <main className="relative z-10 pt-10 md:pt-16 pb-24 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col items-center text-center max-w-4xl mx-auto">
          {/* Pill Badge */}
          <div className="inline-flex items-center gap-2 sm:gap-2.5 max-w-full px-3 sm:px-3.5 py-1.5 rounded-full bg-white/90 dark:bg-[#161b29]/90 border border-slate-200 dark:border-[#464554]/40 shadow-sm mb-8 backdrop-blur-md">
            <span className="flex h-2 w-2 relative shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-500 dark:bg-indigo-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-indigo-600 dark:bg-indigo-400" />
            </span>
            <span className="text-[10px] sm:text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 tracking-wide uppercase truncate">
              {t("landing.badge")}
            </span>
            <Sparkles className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-300 shrink-0" />
          </div>

          {/* Headline */}
          <h1 className="text-4xl sm:text-5xl md:text-[64px] font-bold tracking-[-0.02em] leading-[1.15] text-slate-900 dark:text-[#f8fafc] mb-4">
            {t("landing.heroTitlePrefix")}{" "}
            <span className="bg-clip-text text-transparent bg-gradient-to-r from-[#4F46E5] via-[#6366F1] to-[#818CF8] dark:from-[#818CF8] dark:via-[#A5B4FC] dark:to-[#C7D2FE]">
              {t("landing.heroTitleHighlight")}
            </span>{" "}
            {t("landing.heroTitleSuffix")}
          </h1>

          {/* Subtitle */}
          <p className="text-base md:text-lg text-slate-600 dark:text-[#908fa0] max-w-2xl mx-auto mb-10 leading-relaxed">
            {t("landing.heroSubtitle")}
          </p>

          {/* CTA Group */}
          <div className="flex flex-col sm:flex-row items-center gap-4 mb-16">
            {user ? (
              <>
                <Link
                  href="/"
                  className="w-full sm:w-auto text-[13px] font-semibold text-white bg-gradient-to-r from-[#6366F1] to-[#4F46E5] hover:from-[#7173fa] hover:to-[#574ff0] px-7 py-3 rounded-full shadow-[0_0_28px_rgba(99,102,241,0.45)] hover:shadow-[0_0_36px_rgba(99,102,241,0.65)] transition-all duration-200 active:scale-[0.98] flex items-center justify-center gap-2"
                >
                  {t("landing.enterCatalog")}
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href={isAdmin ? "/admin" : "/dashboard"}
                  className="w-full sm:w-auto text-[13px] font-medium text-slate-700 dark:text-[#f8fafc] bg-white dark:bg-[#161b29]/70 hover:bg-slate-50 dark:hover:bg-[#1a1f2d]/70 border border-slate-200 dark:border-[#464554]/30 hover:border-slate-300 dark:hover:border-[#464554]/60 px-6 py-3 rounded-full backdrop-blur-md transition-all duration-150 flex items-center justify-center gap-2 shadow-sm"
                >
                  <Shield className="h-4 w-4 text-slate-500 dark:text-[#908fa0]" />
                  {isAdmin ? t("nav.adminConsole") : t("nav.myLibrary")}
                </Link>
              </>
            ) : (
              <>
                <Link
                  href="/register"
                  className="w-full sm:w-auto text-[13px] font-semibold text-white bg-gradient-to-r from-[#6366F1] to-[#4F46E5] hover:from-[#7173fa] hover:to-[#574ff0] px-7 py-3 rounded-full shadow-[0_0_28px_rgba(99,102,241,0.45)] hover:shadow-[0_0_36px_rgba(99,102,241,0.65)] transition-all duration-200 active:scale-[0.98] flex items-center justify-center gap-2"
                >
                  {t("landing.startExploring")}
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/login"
                  className="w-full sm:w-auto text-[13px] font-medium text-slate-700 dark:text-[#f8fafc] bg-white dark:bg-[#161b29]/70 hover:bg-slate-50 dark:hover:bg-[#1a1f2d]/70 border border-slate-200 dark:border-[#464554]/30 hover:border-slate-300 dark:hover:border-[#464554]/60 px-6 py-3 rounded-full backdrop-blur-md transition-all duration-150 flex items-center justify-center gap-2 shadow-sm"
                >
                  <Shield className="h-4 w-4 text-slate-500 dark:text-[#908fa0]" />
                  {t("nav.signIn")}
                </Link>
              </>
            )}
          </div>

          {/* ── 3 Capability Highlights ── */}
          <div className="w-full grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="p-6 rounded-xl bg-white/85 dark:bg-[#161b29]/60 backdrop-blur-xl border border-slate-200/90 dark:border-[#464554]/30 hover:border-indigo-500/40 transition-all duration-200 text-left relative overflow-hidden group shadow-md dark:shadow-lg">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-mono text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5 bg-indigo-50 dark:bg-indigo-500/10 px-2 py-0.5 rounded border border-indigo-100 dark:border-transparent">
                  <FileText className="h-3 w-3" />
                  {t("landing.cap1Tag")}
                </span>
              </div>
              <div className="text-lg font-bold text-slate-900 dark:text-[#f8fafc] mb-1">{t("landing.cap1Title")}</div>
              <div className="text-xs text-slate-600 dark:text-[#908fa0]">{t("landing.cap1Desc")}</div>
              <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-gradient-to-r from-transparent via-indigo-500/30 to-transparent group-hover:via-indigo-500/80 transition-all" />
            </div>

            <div className="p-6 rounded-xl bg-white/85 dark:bg-[#161b29]/60 backdrop-blur-xl border border-slate-200/90 dark:border-[#464554]/30 hover:border-indigo-500/40 transition-all duration-200 text-left relative overflow-hidden group shadow-md dark:shadow-lg">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-mono text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5 bg-emerald-50 dark:bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-100 dark:border-transparent">
                  <Clock className="h-3 w-3" />
                  {t("landing.cap2Tag")}
                </span>
              </div>
              <div className="text-lg font-bold text-slate-900 dark:text-[#f8fafc] mb-1">{t("landing.cap2Title")}</div>
              <div className="text-xs text-slate-600 dark:text-[#908fa0]">{t("landing.cap2Desc")}</div>
              <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-gradient-to-r from-transparent via-indigo-500/30 to-transparent group-hover:via-indigo-500/80 transition-all" />
            </div>

            <div className="p-6 rounded-xl bg-white/85 dark:bg-[#161b29]/60 backdrop-blur-xl border border-slate-200/90 dark:border-[#464554]/30 hover:border-indigo-500/40 transition-all duration-200 text-left relative overflow-hidden group shadow-md dark:shadow-lg">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-mono text-violet-700 dark:text-violet-300 flex items-center gap-1.5 bg-violet-50 dark:bg-violet-500/10 px-2 py-0.5 rounded border border-violet-100 dark:border-transparent">
                  <Sparkles className="h-3 w-3" />
                  {t("landing.cap3Tag")}
                </span>
              </div>
              <div className="text-lg font-bold text-slate-900 dark:text-[#f8fafc] mb-1">{t("landing.cap3Title")}</div>
              <div className="text-xs text-slate-600 dark:text-[#908fa0]">{t("landing.cap3Desc")}</div>
              <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-gradient-to-r from-transparent via-indigo-500/30 to-transparent group-hover:via-indigo-500/80 transition-all" />
            </div>
          </div>
        </div>

        {/* ═══════════════════════════════════════════════════
            FEATURES SECTION — Bento Grid
        ═══════════════════════════════════════════════════ */}
        <section className="mt-24 pt-10" id="features">
          <div className="text-center max-w-3xl mx-auto mb-16">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-100 dark:bg-[#1a1f2d] border border-slate-200 dark:border-[#464554]/30 text-indigo-700 dark:text-indigo-300 text-xs font-mono mb-3">
              {t("landing.featuresPill")}
            </div>
            <h2 className="text-3xl md:text-[40px] font-bold text-slate-900 dark:text-[#f8fafc] mb-3 tracking-tight leading-tight">
              {t("landing.featuresTitle")}
            </h2>
            <p className="text-base text-slate-600 dark:text-[#908fa0] leading-relaxed">
              {t("landing.featuresSubtitle")}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Card 1 */}
            <div className="p-8 rounded-2xl bg-white/85 dark:bg-[#161b29]/70 backdrop-blur-xl border border-slate-200/90 dark:border-[#464554]/30 hover:border-indigo-500/50 transition-all duration-300 flex flex-col justify-between group relative overflow-hidden shadow-md dark:shadow-xl">
              <div className="absolute -right-12 -top-12 w-48 h-48 bg-indigo-500/10 rounded-full blur-2xl group-hover:bg-indigo-500/20 transition-all duration-500" />
              <div>
                <div className="w-12 h-12 rounded-xl bg-indigo-50 dark:bg-[#1a1f2d] border border-indigo-100 dark:border-[#464554]/40 flex items-center justify-center text-indigo-600 dark:text-indigo-400 mb-6 group-hover:scale-105 transition-transform shadow-sm">
                  <Search className="h-6 w-6" />
                </div>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-[#f8fafc] mb-2 tracking-tight">
                  {t("landing.feat1Title")}
                </h3>
                <p className="text-sm text-slate-600 dark:text-[#908fa0] leading-relaxed">
                  {t("landing.feat1Desc")}
                </p>
              </div>
            </div>

            {/* Card 2 */}
            <div className="p-8 rounded-2xl bg-white/85 dark:bg-[#161b29]/70 backdrop-blur-xl border border-slate-200/90 dark:border-[#464554]/30 hover:border-indigo-500/50 transition-all duration-300 flex flex-col justify-between group relative overflow-hidden shadow-md dark:shadow-xl">
              <div className="absolute -right-12 -top-12 w-48 h-48 bg-violet-500/10 rounded-full blur-2xl group-hover:bg-violet-500/20 transition-all duration-500" />
              <div>
                <div className="w-12 h-12 rounded-xl bg-violet-50 dark:bg-[#1a1f2d] border border-violet-100 dark:border-[#464554]/40 flex items-center justify-center text-indigo-600 dark:text-indigo-400 mb-6 group-hover:scale-105 transition-transform shadow-sm">
                  <BookMarked className="h-6 w-6" />
                </div>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-[#f8fafc] mb-2 tracking-tight">
                  {t("landing.feat2Title")}
                </h3>
                <p className="text-sm text-slate-600 dark:text-[#908fa0] leading-relaxed">
                  {t("landing.feat2Desc")}
                </p>
              </div>
            </div>

            {/* Card 3 */}
            <div className="p-8 rounded-2xl bg-white/85 dark:bg-[#161b29]/70 backdrop-blur-xl border border-slate-200/90 dark:border-[#464554]/30 hover:border-indigo-500/50 transition-all duration-300 flex flex-col justify-between group relative overflow-hidden shadow-md dark:shadow-xl">
              <div className="absolute -right-12 -top-12 w-48 h-48 bg-[#4F46E5]/15 rounded-full blur-2xl group-hover:bg-[#4F46E5]/25 transition-all duration-500" />
              <div>
                <div className="w-12 h-12 rounded-xl bg-indigo-50 dark:bg-[#1a1f2d] border border-indigo-100 dark:border-[#464554]/40 flex items-center justify-center text-indigo-600 dark:text-indigo-400 mb-6 group-hover:scale-105 transition-transform shadow-sm">
                  <Layers className="h-6 w-6" />
                </div>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-[#f8fafc] mb-2 tracking-tight">
                  {t("landing.feat3Title")}
                </h3>
                <p className="text-sm text-slate-600 dark:text-[#908fa0] mb-6 leading-relaxed">
                  {t("landing.feat3Desc")}
                </p>
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs font-mono text-center">
                <div className="bg-slate-100 dark:bg-[#1a1f2d] py-1.5 rounded border border-slate-200 dark:border-[#464554]/30 text-slate-800 dark:text-[#f8fafc]">.PDF</div>
                <div className="bg-slate-100 dark:bg-[#1a1f2d] py-1.5 rounded border border-slate-200 dark:border-[#464554]/30 text-slate-800 dark:text-[#f8fafc]">.EPUB</div>
                <div className="bg-slate-100 dark:bg-[#1a1f2d] py-1.5 rounded border border-slate-200 dark:border-[#464554]/30 text-indigo-700 dark:text-indigo-300 font-medium">.AUDIO</div>
              </div>
            </div>
          </div>
        </section>

        {/* ═══════════════════════════════════════════════════
            HOW IT WORKS
        ═══════════════════════════════════════════════════ */}
        <section className="mt-24 pt-10" id="how-it-works">
          <div className="text-center max-w-3xl mx-auto mb-16">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-100 dark:bg-[#1a1f2d] border border-slate-200 dark:border-[#464554]/30 text-indigo-700 dark:text-indigo-300 text-xs font-mono mb-3">
              {t("landing.workflowPill")}
            </div>
            <h2 className="text-3xl md:text-[40px] font-bold text-slate-900 dark:text-[#f8fafc] mb-3 tracking-tight leading-tight">
              {t("landing.workflowTitle")}
            </h2>
            <p className="text-base text-slate-600 dark:text-[#908fa0] leading-relaxed">
              {t("landing.workflowSubtitle")}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                step: "01",
                title: t("landing.step1Title"),
                desc: t("landing.step1Desc"),
                icon: Shield,
              },
              {
                step: "02",
                title: t("landing.step2Title"),
                desc: t("landing.step2Desc"),
                icon: Search,
              },
              {
                step: "03",
                title: t("landing.step3Title"),
                desc: t("landing.step3Desc"),
                icon: Quote,
              },
            ].map((s) => (
              <div
                key={s.step}
                className="relative p-8 rounded-2xl bg-white/80 dark:bg-[#161b29]/50 backdrop-blur-md border border-slate-200/90 dark:border-[#464554]/30 hover:border-slate-300 dark:hover:border-[#464554]/60 transition-all duration-200 shadow-sm dark:shadow-none"
              >
                <div className="flex items-center justify-between mb-6">
                  <span className="text-xs font-mono font-semibold text-indigo-700 dark:text-indigo-300 px-3 py-1 rounded-md bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-200 dark:border-indigo-500/20">
                    {s.step}
                  </span>
                  <s.icon className="h-5 w-5 text-slate-500 dark:text-[#908fa0]" />
                </div>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-[#f8fafc] mb-2">{s.title}</h3>
                <p className="text-sm text-slate-600 dark:text-[#908fa0] leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ═══════════════════════════════════════════════════
            FINAL CTA
        ═══════════════════════════════════════════════════ */}
        <section className="mt-24 pt-10 pb-10">
          <div className="relative rounded-3xl bg-gradient-to-b from-indigo-50/90 via-slate-50 to-white dark:from-[#10172e] dark:to-[#090e1b] border border-indigo-100 dark:border-[#464554]/40 p-6 sm:p-8 md:p-20 text-center overflow-hidden shadow-xl dark:shadow-[0_12px_48px_rgba(0,0,0,0.6)]">
            <div className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[min(600px,100vw)] h-[300px] bg-[radial-gradient(ellipse,_rgba(99,102,241,0.2)_0%,_transparent_70%)] dark:bg-[radial-gradient(ellipse,_rgba(99,102,241,0.25)_0%,_transparent_70%)] blur-2xl" />

            <div className="relative z-10 max-w-2xl mx-auto">
              <h2 className="text-3xl md:text-[40px] font-bold text-slate-900 dark:text-[#f8fafc] mb-3 tracking-tight leading-tight">
                {t("landing.ctaTitle")}
              </h2>
              <p className="text-base text-slate-600 dark:text-[#908fa0] mb-10 leading-relaxed">
                {t("landing.ctaSubtitle")}
              </p>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                {user ? (
                  <>
                    <Link
                      href="/"
                      className="w-full sm:w-auto text-[13px] font-semibold text-white bg-gradient-to-r from-[#6366F1] to-[#4F46E5] hover:from-[#7173fa] hover:to-[#574ff0] px-8 py-3.5 rounded-full shadow-[0_0_32px_rgba(99,102,241,0.5)] hover:shadow-[0_0_42px_rgba(99,102,241,0.7)] transition-all duration-200 active:scale-[0.98] flex items-center justify-center gap-2"
                    >
                      <span>{t("landing.enterCatalog")}</span>
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                    <Link
                      href={isAdmin ? "/admin" : "/dashboard"}
                      className="w-full sm:w-auto text-[13px] font-medium text-slate-700 dark:text-[#f8fafc] bg-white dark:bg-white/5 hover:bg-slate-50 dark:hover:bg-white/10 border border-slate-200 dark:border-white/10 px-8 py-3.5 rounded-full backdrop-blur-md transition-all duration-150 flex items-center justify-center gap-2 shadow-sm"
                    >
                      <Shield className="h-4 w-4 text-slate-500 dark:text-[#908fa0]" />
                      <span>{isAdmin ? t("nav.adminConsole") : t("nav.myLibrary")}</span>
                    </Link>
                  </>
                ) : (
                  <>
                    <Link
                      href="/register"
                      className="w-full sm:w-auto text-[13px] font-semibold text-white bg-gradient-to-r from-[#6366F1] to-[#4F46E5] hover:from-[#7173fa] hover:to-[#574ff0] px-8 py-3.5 rounded-full shadow-[0_0_32px_rgba(99,102,241,0.5)] hover:shadow-[0_0_42px_rgba(99,102,241,0.7)] transition-all duration-200 active:scale-[0.98]"
                    >
                      {t("landing.createAccount")}
                    </Link>
                    <Link
                      href="/login"
                      className="w-full sm:w-auto text-[13px] font-medium text-slate-700 dark:text-[#f8fafc] bg-white dark:bg-white/5 hover:bg-slate-50 dark:hover:bg-white/10 border border-slate-200 dark:border-white/10 px-8 py-3.5 rounded-full backdrop-blur-md transition-all duration-150 shadow-sm"
                    >
                      {t("nav.signIn")}
                    </Link>
                  </>
                )}
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* ═══════════════════════════════════════════════════
          MINIMAL FOOTER
      ═══════════════════════════════════════════════════ */}
      <footer className="w-full border-t border-slate-200 dark:border-[#464554]/30 bg-white dark:bg-[#090e1b] relative z-10 transition-colors duration-300">
        <div className="max-w-7xl mx-auto px-6 py-8 flex flex-col md:flex-row justify-between items-center gap-4">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded overflow-hidden flex items-center justify-center bg-indigo-600">
              <BookOpen className="h-3 w-3 text-white" />
            </div>
            <span className="text-sm font-bold text-slate-900 dark:text-[#f8fafc]">{t("brand.name")}</span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[11px] font-semibold text-slate-600 dark:text-[#908fa0] uppercase tracking-wider">
            <a href="#features" className="hover:text-indigo-600 dark:hover:text-indigo-300 transition-colors">{t("landing.capabilities")}</a>
            <a href="#how-it-works" className="hover:text-indigo-600 dark:hover:text-indigo-300 transition-colors">{t("landing.howItWorks")}</a>
            <Link href="/login" className="hover:text-indigo-600 dark:hover:text-indigo-300 transition-colors">{t("nav.signIn")}</Link>
            <Link href="/register" className="hover:text-indigo-600 dark:hover:text-indigo-300 transition-colors">{t("landing.register")}</Link>
          </div>
        </div>

        <div className="border-t border-slate-200/80 dark:border-[#464554]/15 py-4 text-center text-xs text-slate-500 dark:text-[#908fa0]/70">
          <p>© {new Date().getFullYear()} {t("landing.footerCopyright")}</p>
        </div>
      </footer>
    </div>
  );
}
