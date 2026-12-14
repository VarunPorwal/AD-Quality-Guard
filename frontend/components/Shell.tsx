"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowRight, BadgeCheck, BarChart3, BookOpen, Cloud, FilePen, GitBranch, History, Home, Inbox, Moon, Sun, Target } from "lucide-react";
import { api } from "@/lib/api";

const NAV: [string, string, any][] = [["/overview", "Home", Home], ["/review", "Check an ad", FilePen], ["/queue", "Waiting for you", Inbox], ["/approved", "Approved ads", BadgeCheck], ["/rulebook", "Rules", BookOpen]];
const ADMIN: [string, string, any][] = [["/dashboard", "Impact", BarChart3], ["/evals", "Accuracy", Target], ["/activity", "Activity", History], ["/workflow", "How it works", GitBranch]];
const ROLES: [string, string][] = [["creative_lead", "Creative lead"], ["reviewer", "Reviewer"], ["viewer", "Viewer"]];

/** Wordmark: serif name with a small cloud, like a consumer sleep brand. */
function Wordmark({ light = true }: { light?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 font-serif font-bold text-[24px] leading-none ${light ? "text-white" : "text-ink"}`}>
      Driftwell<Cloud size={22} strokeWidth={1.6} className="-mb-0.5" />
    </span>
  );
}

export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [role, setRole] = useState("creative_lead");
  const [waiting, setWaiting] = useState<number | null>(null);
  const [theme, setTheme] = useState("light");
  useEffect(() => { setRole(localStorage.getItem("role") || "creative_lead"); setTheme(document.documentElement.dataset.theme || "light"); }, []);
  const flip = () => { const t = theme === "dark" ? "light" : "dark"; document.documentElement.dataset.theme = t; localStorage.setItem("theme", t); setTheme(t); };
  const themeBtn = (
    <button onClick={flip} aria-label="Switch colour theme" className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-[13.5px] text-white/70 border border-white/15 hover:text-white hover:border-white/35 transition">
      {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}{theme === "dark" ? "Light" : "Dark"}
    </button>);
  useEffect(() => { api("/queue").then((q: any[]) => setWaiting(q.length)).catch(() => setWaiting(null)); }, [path]);
  const isOn = (h: string) => (h === "/overview" ? path === "/" || path.startsWith(h) : path.startsWith(h));
  const href = (h: string) => (h === "/overview" ? "/" : h);
  const item = ([h, l, I]: [string, string, any], small = false) => (
    <Link key={h} href={href(h)} aria-current={isOn(h) ? "page" : undefined}
      className={`group relative flex items-center gap-3 rounded-lg px-3 ${small ? "py-2 text-[14.5px]" : "py-2.5 text-[15.5px]"} font-medium transition ${isOn(h) ? "bg-white/10 text-white" : "text-white/70 hover:text-white hover:bg-white/5"}`}>
      {isOn(h) && <i className="absolute -left-4 top-2 bottom-2 w-[3px] rounded-r bg-gold-light" />}
      <I size={small ? 17 : 19} strokeWidth={1.7} className={isOn(h) ? "text-gold-light" : "text-white/55 group-hover:text-white/80"} />
      <span className="flex-1">{l}</span>
      {h === "/queue" && !!waiting && <span className="rounded-full bg-white text-navy-900 text-[12px] font-bold min-w-[22px] text-center px-1.5 leading-[20px]">{waiting}</span>}
    </Link>);
  const roleSelect = (cls = "") => (
    <select aria-label="Your role" className={`bg-transparent text-white text-[14px] rounded-lg px-2.5 py-2 border border-white/20 focus:outline-none hover:border-white/40 [color-scheme:dark] ${cls}`} value={role}
      onChange={(e) => { localStorage.setItem("role", e.target.value); location.reload(); }}>
      {ROLES.map(([r, l]) => <option key={r} value={r} className="bg-ink-nav">{l}</option>)}
    </select>);
  return (
    <div className="min-h-screen">
      <aside className="hidden lg:flex flex-col fixed inset-y-0 left-0 z-40 w-[252px] bg-ink-nav text-white px-4 py-6 overflow-y-auto border-r border-white/[.06]">
        <Link href="/" className="px-2" aria-label="Driftwell home"><Wordmark /><div className="text-[12px] text-white/45 mt-1.5 tracking-[.08em] uppercase">Ad Quality Guard</div></Link>
        <Link href="/review" className="btn-gold mt-7 w-full">New check <ArrowRight size={16} /></Link>
        <nav className="mt-7 space-y-1">{NAV.map((n) => item(n))}</nav>
        {role === "creative_lead" && <>
          <div className="mt-8 mb-2 px-3 text-[12px] font-semibold uppercase tracking-[.12em] text-white/40">For leads</div>
          <nav className="space-y-0.5">{ADMIN.map((n) => item(n, true))}</nav></>}
        <div className="mt-auto pt-6 border-t border-white/10">
          <label className="block px-1 text-[12px] text-white/45 mb-1.5">Signed in as</label>
          <div className="flex gap-2">{roleSelect("flex-1 min-w-0")}{themeBtn}</div>
          <p className="px-1 mt-4 text-[11.5px] leading-snug text-white/35">Driftwell Sleep is a fictional brand used for this demo.</p>
        </div>
      </aside>
      <header className="lg:hidden bg-ink-nav text-white sticky top-0 z-30">
        <div className="px-4 h-14 flex items-center justify-between"><Link href="/"><Wordmark /></Link><div className="flex gap-2">{themeBtn}{roleSelect()}</div></div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-2">{[...NAV, ...(role === "creative_lead" ? ADMIN : [])].map(([h, l]) => (
          <Link key={h} href={href(h)} className={`whitespace-nowrap rounded-full px-3 py-1.5 text-[14px] ${isOn(h) ? "bg-white/15 text-white" : "text-white/70"}`}>{l}{h === "/queue" && waiting ? ` (${waiting})` : ""}</Link>))}</nav>
      </header>
      <div className="lg:pl-[252px] min-h-screen flex flex-col">
        {!!waiting && !path.startsWith("/queue") && (
          <Link href="/queue" className="bg-accent-tint text-ink text-center text-[14.5px] py-2.5 px-8 border-b border-sand-200 hover:bg-beige-200/60 transition">
            Waiting on you: <span className="font-bold text-accent">{waiting} ad{waiting > 1 ? "s" : ""} ready for a decision</span> <ArrowRight size={15} className="inline -mt-0.5" />
          </Link>)}
        <main className="flex-1 px-5 lg:px-10 pb-16">{children}</main>
      </div>
    </div>
  );
}

/** Warm beige band that opens every page, with a serif title. Spans the full content width. */
export function PageHeader({ eyebrow, title, sub, action, children }: { eyebrow: string; title: string; sub?: string; action?: React.ReactNode; children?: React.ReactNode }) {
  const clean = title.replace(/[*_]/g, "");
  return (
    <section className="-mx-5 lg:-mx-10 px-5 lg:px-10 mb-7 py-9 bg-hero border-b border-sand-200">
      <div className="flex items-end justify-between gap-6 flex-wrap">
        <div>
          <div className="eyebrow mb-2.5">{eyebrow}</div>
          <h1 className="text-[36px] leading-[1.12] max-w-3xl">{clean}</h1>
          {sub && <p className="text-ink-soft mt-2 max-w-2xl text-[16px] leading-relaxed">{sub}</p>}
        </div>
        {action}
      </div>
      {children && <div className="mt-8 bg-sand-50 rounded-2xl shadow-soft overflow-hidden">{children}</div>}
    </section>
  );
}

/** Plain-English label for a review status. */
export const statusLabel = (s: string) => ({ AWAITING_APPROVAL: "Waiting for approval", NEEDS_HUMAN: "Needs a person", APPROVED: "Approved", REJECTED: "Sent back", RUNNING: "Checking" } as Record<string, string>)[s] ?? s.toLowerCase();

const TONE: Record<string, string> = {
  good: "text-ok", bad: "text-bad", warn: "text-warn", neutral: "text-ink-soft", info: "text-accent",
};
export const toneOf = (v?: string | null) =>
  ["pass", "PASS", "APPROVED", "ACTIVE", "ACCEPTED"].includes(v ?? "") ? "good"
  : ["fail", "FAIL", "REJECTED"].includes(v ?? "") ? "bad"
  : ["unsure", "UNSURE", "NEEDS_HUMAN", "DRAFT"].includes(v ?? "") ? "warn"
  : ["AWAITING_APPROVAL"].includes(v ?? "") ? "info" : "neutral";

export function Chip({ v, tone, children }: { v?: string | null; tone?: string; children?: React.ReactNode }) {
  const t = tone ?? toneOf(v);
  const dot = { good: "bg-ok", bad: "bg-bad", warn: "bg-warn", info: "bg-accent", neutral: "bg-ink-mute" }[t];
  return <span className={`pill border border-sand-200 bg-sand-50 whitespace-nowrap ${TONE[t]}`}><i className={`w-2 h-2 rounded-full ${dot}`} />{children ?? v}</span>;
}

export function Err({ e }: { e: string }) {
  return e ? <div className="rounded-lg border border-bad/20 bg-bad-bg text-bad px-4 py-3 text-[13px] my-3">{e}</div> : null;
}

export function Empty({ title, sub }: { title: string; sub?: string }) {
  return <div className="rounded-2xl border border-dashed border-sand-300 bg-sand-50/70 text-center py-14"><div className="font-serif font-bold text-[22px]">{title}</div>{sub && <p className="text-ink-mute mt-1 max-w-sm mx-auto">{sub}</p>}</div>;
}

export function Highlight({ text, evidence }: { text: string; evidence: (string | null)[] }) {
  const ev = evidence.filter((e): e is string => !!e && text.includes(e));
  if (!ev.length) return <>{text}</>;
  const re = new RegExp("(" + ev.map((e) => e.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")", "g");
  return <>{text.split(re).map((p, i) => ev.includes(p) ? <mark key={i} className="mark-hl rounded px-0.5 [box-decoration-break:clone]">{p}</mark> : <span key={i}>{p}</span>)}</>;
}

/** Light KPI card for body content. */
export function Stat({ label, value, hint, tone }: { label: string; value: React.ReactNode; hint?: string; tone?: "good" | "bad" }) {
  return (
    <div className={`card !p-5 ${tone === "bad" ? "!border-bad/40" : ""}`} title={hint}>
      <div className="text-[13.5px] font-semibold text-ink-soft mb-1.5">{label}</div>
      <div className={`font-serif font-bold text-[32px] leading-none ${tone === "bad" ? "text-bad" : tone === "good" ? "text-ok" : ""}`}>{value}</div>
      {hint && <div className="text-[12.5px] text-ink-mute mt-2 leading-snug">{hint}</div>}
    </div>
  );
}

/** KPI cell for the black band: hairline-divided like a spec sheet. */
export function Kpi({ label, value, hint, tone, ring, index }: { label: string; value: React.ReactNode; hint?: string; tone?: "good" | "bad"; ring?: number | null; index?: string }) {
  const c = tone === "bad" ? "#B03A2E" : tone === "good" ? "#2E7D4F" : "#333333";
  return (
    <div className="px-6 py-6 border-sand-300 [&:not(:first-child)]:lg:border-l flex items-start justify-between gap-4">
      <div className="min-w-0">
        <div className="text-[13px] font-semibold text-ink-mute">{index && <span className="text-gold mr-2">{index}</span>}{label}</div>
        <div className="font-serif font-bold text-[36px] leading-none mt-3" style={{ color: c }}>{value}</div>
        {hint && <div className="text-[12.5px] text-ink-mute mt-3">{hint}</div>}
      </div>
      {ring != null && (
        <svg width="46" height="46" viewBox="0 0 54 54" className="shrink-0 mt-1">
          <circle cx="27" cy="27" r="22" fill="none" stroke="#E5E3DF" strokeWidth="4" />
          <circle cx="27" cy="27" r="22" fill="none" stroke="#1F5FD1" strokeWidth="4" strokeLinecap="round" strokeDasharray={`${ring * 138.2} 138.2`} transform="rotate(-90 27 27)" />
        </svg>
      )}
    </div>
  );
}
