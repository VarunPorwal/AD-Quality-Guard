"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowRight, Cloud } from "lucide-react";
import { api } from "@/lib/api";

const NAV: [string, string][] = [["/overview", "Home"], ["/review", "Check an ad"], ["/queue", "Waiting for you"], ["/rulebook", "Rules"]];
const ADMIN: [string, string][] = [["/dashboard", "Impact"], ["/evals", "Accuracy"], ["/workflow", "How it works"]];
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
  useEffect(() => setRole(localStorage.getItem("role") || "creative_lead"), []);
  useEffect(() => { api("/queue").then((q: any[]) => setWaiting(q.length)).catch(() => setWaiting(null)); }, [path]);
  const isOn = (h: string) => (h === "/overview" ? path === "/" || path.startsWith(h) : path.startsWith(h));
  const href = (h: string) => (h === "/overview" ? "/" : h);
  return (
    <div className="min-h-screen flex flex-col overflow-x-hidden">
      <header className="bg-ink-nav text-white sticky top-0 z-30">
        <div className="max-w-[1280px] mx-auto px-6 h-16 flex items-center gap-10">
          <Link href="/" className="shrink-0" aria-label="Driftwell home"><Wordmark /></Link>
          <nav className="flex gap-7 h-full items-stretch overflow-x-auto">
            {NAV.map(([h, l]) => (
              <Link key={h} href={href(h)} className={`flex items-center relative text-[16.5px] font-medium transition ${isOn(h) ? "text-white" : "text-white/75 hover:text-white"}`}>
                {l}{h === "/queue" && !!waiting && <span className="ml-1.5 rounded-full bg-gold-light text-navy-900 text-[11.5px] font-bold px-1.5 leading-[18px]">{waiting}</span>}
                {isOn(h) && <i className="absolute left-0 right-0 bottom-0 h-[3px] bg-gold-light" />}
              </Link>))}
          </nav>
          <div className="ml-auto flex items-center gap-6 h-full">
            {role === "creative_lead" && <div className="hidden lg:flex gap-5 h-full items-stretch">{ADMIN.map(([h, l]) => (
              <Link key={h} href={h} className={`flex items-center relative text-[15px] transition ${isOn(h) ? "text-white" : "text-white/60 hover:text-white"}`}>{l}{isOn(h) && <i className="absolute left-0 right-0 bottom-0 h-[3px] bg-gold-light" />}</Link>))}</div>}
            <select aria-label="Your role" className="bg-transparent text-white text-[14px] rounded-lg px-2.5 py-1.5 border border-white/25 focus:outline-none hover:border-white/50 [color-scheme:dark]" value={role}
              onChange={(e) => { localStorage.setItem("role", e.target.value); location.reload(); }}>
              {ROLES.map(([r, l]) => <option key={r} value={r} className="bg-ink-nav">{l}</option>)}
            </select>
          </div>
        </div>
      </header>
      <div className="bg-navy text-white">
        <div className="max-w-[1280px] mx-auto px-6 py-2.5 text-center text-[16px] tracking-[.01em]">
          {waiting ? <Link href="/queue" className="inline-flex items-center gap-2 hover:opacity-90">
              <span className="uppercase font-medium">Waiting on you:</span><span className="font-bold text-gold-light">{waiting} ad{waiting > 1 ? "s" : ""} ready for a decision</span><ArrowRight size={16} /></Link>
            : <span className="uppercase font-medium">Every ad checked <span className="text-gold-light font-bold">before</span> it goes live</span>}
        </div>
      </div>
      <main className="flex-1 w-full max-w-[1280px] mx-auto px-6 pb-20">{children}</main>
      <footer className="bg-ink-nav text-white">
        <div className="max-w-[1280px] mx-auto px-6 pt-12 pb-8">
          <div className="flex flex-wrap items-end justify-between gap-6 pb-8 border-b border-white/15">
            <div><Wordmark /><p className="font-serif text-[26px] text-white/90 mt-3">Every ad, checked before it ships.</p></div>
            <Link href="/review" className="btn-gold">Check an ad <ArrowRight size={16} /></Link>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 pt-8 text-[14.5px]">
            <div><div className="font-serif text-[19px] mb-3">Your work</div>{NAV.map(([h, l]) => <Link key={h} href={href(h)} className="block text-white/70 hover:text-white py-0.5">{l}</Link>)}</div>
            <div><div className="font-serif text-[19px] mb-3">For leads</div>{ADMIN.map(([h, l]) => <Link key={h} href={h} className="block text-white/70 hover:text-white py-0.5">{l}</Link>)}</div>
            <div className="col-span-2"><div className="font-serif text-[19px] mb-3">Our promise</div>
              <p className="text-white/70 max-w-md">Clear rules are enforced automatically. Judgement calls are flagged with the exact words. Nothing goes live without a person&apos;s approval.</p></div>
          </div>
          <div className="pt-10 text-[13px] text-white/45">Driftwell Sleep is a fictional brand used for this demo.</div>
        </div>
      </footer>
    </div>
  );
}

/** Warm beige band that opens every page, with a serif title. Children sit in a white panel below the copy. */
export function PageHeader({ eyebrow, title, sub, action, children }: { eyebrow: string; title: string; sub?: string; action?: React.ReactNode; children?: React.ReactNode }) {
  const clean = title.replace(/[*_]/g, "");
  return (
    <section className="relative w-screen left-1/2 -translate-x-1/2 mb-10 overflow-hidden" style={{ background: "linear-gradient(100deg, #D9C7A7 0%, #E9DDC8 45%, #F1EADF 100%)" }}>
      <div className="absolute inset-0 pointer-events-none" style={{ background: "radial-gradient(600px 260px at 85% 20%, rgba(255,255,255,.55), transparent 70%)" }} />
      <div className="relative max-w-[1280px] mx-auto px-6 py-12">
        <div className="flex items-end justify-between gap-6 flex-wrap">
          <div>
            <div className="eyebrow mb-3">{eyebrow}</div>
            <h1 className="text-[42px] leading-[1.12] max-w-3xl">{clean}</h1>
            {sub && <p className="text-ink-soft mt-3 max-w-2xl text-[18px] leading-relaxed">{sub}</p>}
          </div>
          {action}
        </div>
        {children && <div className="mt-8 bg-white rounded-2xl shadow-soft overflow-hidden">{children}</div>}
      </div>
    </section>
  );
}

const TONE: Record<string, string> = {
  good: "bg-ok-bg text-ok", bad: "bg-bad-bg text-bad", warn: "bg-warn-bg text-warn", neutral: "bg-sand-200 text-ink-soft", info: "bg-mist-100 text-mist-700",
};
export const toneOf = (v?: string | null) =>
  ["pass", "PASS", "APPROVED", "ACTIVE", "ACCEPTED"].includes(v ?? "") ? "good"
  : ["fail", "FAIL", "REJECTED"].includes(v ?? "") ? "bad"
  : ["unsure", "UNSURE", "NEEDS_HUMAN", "DRAFT"].includes(v ?? "") ? "warn"
  : ["AWAITING_APPROVAL"].includes(v ?? "") ? "info" : "neutral";

export function Chip({ v, tone, children }: { v?: string | null; tone?: string; children?: React.ReactNode }) {
  const t = tone ?? toneOf(v);
  const dot = { good: "#2E7D4F", bad: "#B03A2E", warn: "#8F6C1A", info: "#3E5A70", neutral: "#757A8E" }[t];
  return <span className={`pill ${TONE[t]}`}><i className="w-1.5 h-1.5 rounded-full" style={{ background: dot }} />{children ?? v}</span>;
}

export function Err({ e }: { e: string }) {
  return e ? <div className="rounded-lg border border-bad/20 bg-bad-bg text-bad px-4 py-3 text-[13px] my-3">{e}</div> : null;
}

export function Empty({ title, sub }: { title: string; sub?: string }) {
  return <div className="rounded-2xl border border-dashed border-sand-300 bg-white/70 text-center py-14"><div className="font-serif font-bold text-[22px]">{title}</div>{sub && <p className="text-ink-mute mt-1 max-w-sm mx-auto">{sub}</p>}</div>;
}

export function Highlight({ text, evidence }: { text: string; evidence: (string | null)[] }) {
  const ev = evidence.filter((e): e is string => !!e && text.includes(e));
  if (!ev.length) return <>{text}</>;
  const re = new RegExp("(" + ev.map((e) => e.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")", "g");
  return <>{text.split(re).map((p, i) => ev.includes(p) ? <mark key={i} className="bg-[#F6DFA4] text-ink rounded px-0.5 [box-decoration-break:clone]">{p}</mark> : <span key={i}>{p}</span>)}</>;
}

/** Light KPI card for body content. */
export function Stat({ label, value, hint, tone }: { label: string; value: React.ReactNode; hint?: string; tone?: "good" | "bad" }) {
  return (
    <div className={`card !p-4 ${tone === "bad" ? "!border-bad/40" : ""}`} title={hint}>
      <div className="label !mb-2">{label}</div>
      <div className={`font-serif font-bold text-[32px] leading-none ${tone === "bad" ? "text-bad" : tone === "good" ? "text-ok" : ""}`}>{value}</div>
      {hint && <div className="text-[11.5px] text-ink-mute mt-2 leading-snug">{hint}</div>}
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
          <circle cx="27" cy="27" r="22" fill="none" stroke="#E0BE70" strokeWidth="4" strokeLinecap="round" strokeDasharray={`${ring * 138.2} 138.2`} transform="rotate(-90 27 27)" />
        </svg>
      )}
    </div>
  );
}
