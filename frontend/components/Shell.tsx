"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const NAV: [string, string][] = [["/overview", "Home"], ["/review", "Check an ad"], ["/queue", "Waiting for you"], ["/rulebook", "Rules"]];
const ADMIN: [string, string][] = [["/dashboard", "Impact"], ["/evals", "Accuracy"], ["/workflow", "How it works"]];
const ROLES: [string, string][] = [["creative_lead", "Creative lead"], ["reviewer", "Reviewer"], ["viewer", "Viewer"]];

function Mark() {
  return <span className="w-9 h-9 rounded-xl hero text-white grid place-items-center text-[13px] font-bold">AQ</span>;
}

export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [role, setRole] = useState("creative_lead");
  useEffect(() => setRole(localStorage.getItem("role") || "creative_lead"), []);
  const link = (on: boolean) => `px-3.5 flex items-center relative transition text-[14px] font-medium ${on ? "text-ink" : "text-ink-mute hover:text-ink"}`;
  const bar = <i className="absolute left-3 right-3 bottom-0 h-[2px] rounded-t bg-gold" />;
  return (
    <div className="min-h-screen overflow-x-hidden">
      <header className="bg-white/70 backdrop-blur-xl sticky top-0 z-30 border-b border-white/80 shadow-[0_8px_30px_-20px_rgba(79,70,229,.35)]">
        <div className="max-w-[1320px] mx-auto px-6 h-[60px] flex items-center gap-8">
          <Link href="/" className="flex items-center gap-3 shrink-0">
            <Mark />
            <div className="leading-tight"><div className="font-bold text-[15px]">Driftwell</div><div className="text-[11.5px] text-ink-mute">Ad Quality Guard</div></div>
          </Link>
          <nav className="flex overflow-x-auto h-full items-stretch">
            {NAV.map(([h, l]) => {
              const on = h === "/overview" ? path === "/" || path.startsWith(h) : path.startsWith(h);
              return <Link key={h} href={h === "/overview" ? "/" : h} className={link(on)}>{l}{on && bar}</Link>;
            })}
            {role === "creative_lead" && <span className="ml-3 pl-4 border-l border-sand-300 flex items-stretch">{ADMIN.map(([h, l]) => <Link key={h} href={h} className={link(path.startsWith(h)) + " !text-[13px]"}>{l}{path.startsWith(h) && bar}</Link>)}</span>}
          </nav>
          <div className="ml-auto hidden md:flex items-center gap-3">
            <select className="bg-white text-ink text-[13px] rounded-lg px-2.5 py-1.5 border border-sand-300 focus:outline-none focus:border-gold" value={role}
              onChange={(e) => { localStorage.setItem("role", e.target.value); location.reload(); }}>
              {ROLES.map(([r, l]) => <option key={r} value={r}>{l}</option>)}
            </select>
          </div>
        </div>
      </header>
      <main className="max-w-[1320px] mx-auto px-6 pb-16">{children}</main>
    </div>
  );
}

export function PageHeader({ eyebrow, title, sub, action, children }: { eyebrow: string; title: string; sub?: string; action?: React.ReactNode; children?: React.ReactNode }) {
  const clean = title.replace(/[*_]/g, "");
  return (
    <section className="pt-10 pb-8">
      <div className="flex items-end justify-between gap-6 flex-wrap">
        <div>
          <div className="text-[13px] font-semibold text-gold mb-2">{eyebrow}</div>
          <h1 className="text-[38px] leading-tight font-bold max-w-3xl bg-gradient-to-r from-ink via-[#3B35B8] to-[#7C3AED] bg-clip-text text-transparent">{clean}</h1>
          {sub && <p className="text-ink-soft mt-2 max-w-2xl text-[15.5px]">{sub}</p>}
        </div>
        {action}
      </div>
      {children && <div className="mt-6 glass rounded-2xl overflow-hidden">{children}</div>}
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
  const dot = { good: "#15803D", bad: "#A82E27", warn: "#85590D", info: "#3E5A70", neutral: "#757A8E" }[t];
  return <span className={`pill ${TONE[t]}`}><i className="w-1.5 h-1.5 rounded-full" style={{ background: dot }} />{children ?? v}</span>;
}

export function Err({ e }: { e: string }) {
  return e ? <div className="rounded-lg border border-bad/20 bg-bad-bg text-bad px-4 py-3 text-[13px] my-3">{e}</div> : null;
}

export function Empty({ title, sub }: { title: string; sub?: string }) {
  return <div className="rounded-lg border border-dashed border-sand-300 bg-white/60 text-center py-14"><div className="font-extrabold text-lg">{title}</div>{sub && <p className="text-ink-mute mt-1 max-w-sm mx-auto">{sub}</p>}</div>;
}

export function Highlight({ text, evidence }: { text: string; evidence: (string | null)[] }) {
  const ev = evidence.filter((e): e is string => !!e && text.includes(e));
  if (!ev.length) return <>{text}</>;
  const re = new RegExp("(" + ev.map((e) => e.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")", "g");
  return <>{text.split(re).map((p, i) => ev.includes(p) ? <mark key={i} className="bg-[#FFE9A8] text-ink rounded px-0.5 [box-decoration-break:clone]">{p}</mark> : <span key={i}>{p}</span>)}</>;
}

/** Light KPI card for body content. */
export function Stat({ label, value, hint, tone }: { label: string; value: React.ReactNode; hint?: string; tone?: "good" | "bad" }) {
  return (
    <div className={`card !p-4 ${tone === "bad" ? "!border-bad/40" : ""}`} title={hint}>
      <div className="label !mb-2">{label}</div>
      <div className={`font-extrabold text-[30px] tracking-tight leading-none ${tone === "bad" ? "text-bad" : tone === "good" ? "text-ok" : ""}`}>{value}</div>
      {hint && <div className="text-[11.5px] text-ink-mute mt-2 leading-snug">{hint}</div>}
    </div>
  );
}

/** KPI cell for the black band: hairline-divided like a spec sheet. */
export function Kpi({ label, value, hint, tone, ring, index }: { label: string; value: React.ReactNode; hint?: string; tone?: "good" | "bad"; ring?: number | null; index?: string }) {
  const c = tone === "bad" ? "#B91C1C" : tone === "good" ? "#15803D" : "#1A1D23";
  return (
    <div className="px-6 py-6 border-sand-300 [&:not(:first-child)]:lg:border-l flex items-start justify-between gap-4">
      <div className="min-w-0">
        <div className=" text-[10.5px] uppercase tracking-[.16em] text-ink-mute">{index && <span className="text-gold mr-2">{index}</span>}{label}</div>
        <div className="font-display font-semibold text-[36px] leading-none font-bold mt-4" style={{ color: c }}>{value}</div>
        {hint && <div className="text-[12.5px] text-ink-mute mt-3">{hint}</div>}
      </div>
      {ring != null && (
        <svg width="46" height="46" viewBox="0 0 54 54" className="shrink-0 mt-1">
          <circle cx="27" cy="27" r="22" fill="none" stroke="#ECECE6" strokeWidth="4" />
          <circle cx="27" cy="27" r="22" fill="none" stroke="#6366F1" strokeWidth="4" strokeLinecap="round" strokeDasharray={`${ring * 138.2} 138.2`} transform="rotate(-90 27 27)" />
        </svg>
      )}
    </div>
  );
}
