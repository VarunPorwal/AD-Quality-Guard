"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const NAV: [string, string][] = [["/overview", "Overview"], ["/review", "Review"], ["/workflow", "Workflow"], ["/queue", "Queue"], ["/rulebook", "Rulebook"], ["/evals", "Evals"], ["/dashboard", "Impact"]];
const ROLES: [string, string][] = [["creative_lead", "Creative lead"], ["reviewer", "Reviewer"], ["viewer", "Viewer"]];

function Mark() {
  return (
    <svg width="34" height="34" viewBox="0 0 32 32" aria-hidden>
      <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#F1D78F" /><stop offset="1" stopColor="#C79344" /></linearGradient></defs>
      <rect width="32" height="32" rx="8" fill="url(#g)" />
      <circle cx="12.5" cy="17" r="5.5" fill="#1B1F36" /><circle cx="19.5" cy="15" r="6.5" fill="#fff" /><circle cx="22" cy="19" r="4" fill="#1B1F36" />
    </svg>
  );
}

export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [role, setRole] = useState("creative_lead");
  useEffect(() => setRole(localStorage.getItem("role") || "creative_lead"), []);
  return (
    <div className="min-h-screen overflow-x-hidden">
      <header className="bg-[#1B1F36] text-white sticky top-0 z-30 border-b border-white/10">
        <div className="max-w-[1480px] mx-auto px-6 h-[60px] flex items-center gap-8">
          <Link href="/" className="flex items-center gap-3 shrink-0">
            <Mark />
            <div className="leading-none"><div className="font-extrabold text-[16px] tracking-tight">Driftwell</div><div className="text-[9.5px] tracking-[.22em] uppercase text-white/50 mt-1">Ad Quality Guard</div></div>
          </Link>
          <nav className="flex gap-0.5 text-[13px] font-semibold overflow-x-auto h-full items-stretch">
            {NAV.map(([h, l]) => {
              const on = h === "/overview" ? path === "/" || path.startsWith(h) : path.startsWith(h);
              return <Link key={h} href={h === "/overview" ? "/" : h} className={`px-3.5 flex items-center relative transition ${on ? "text-white" : "text-white/55 hover:text-white"}`}>{l}{on && <i className="absolute left-3 right-3 bottom-0 h-[3px] rounded-t bg-gold" />}</Link>;
            })}
          </nav>
          <div className="ml-auto hidden md:flex items-center gap-3">
            <span className="hidden lg:flex items-center gap-1.5 text-[11.5px] text-white/60"><i className="w-1.5 h-1.5 rounded-full bg-[#3DD9A0] shadow-[0_0_8px_#3DD9A0]" />Live</span>
            <select className="bg-[#2A2F55] text-white text-[12.5px] rounded-md px-2.5 py-1.5 border border-white/15 focus:outline-none hover:bg-[#333968] [color-scheme:dark]" value={role}
              onChange={(e) => { localStorage.setItem("role", e.target.value); location.reload(); }}>
              {ROLES.map(([r, l]) => <option key={r} value={r} className="bg-[#2A2F55] text-white">{l}</option>)}
            </select>
          </div>
        </div>
      </header>
      <main className="max-w-[1480px] mx-auto px-6 pb-16">{children}</main>
    </div>
  );
}

/** Full-bleed navy band that opens every page. Children (e.g. KPI tiles) sit inside the band. */
export function PageHeader({ eyebrow, title, sub, action, children }: { eyebrow: string; title: string; sub?: string; action?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <>
      <section className="relative bg-[#1B1F36] text-white overflow-hidden w-screen left-1/2 -translate-x-1/2 mb-8">
        <div className="absolute inset-0 pointer-events-none" style={{ background: "radial-gradient(900px 340px at 88% -20%, rgba(224,190,112,.22), transparent 60%), radial-gradient(700px 300px at 0% 120%, rgba(110,140,200,.14), transparent 60%)" }} />
        <div className="absolute inset-0 pointer-events-none opacity-[.35]" style={{ backgroundImage: "radial-gradient(rgba(255,255,255,.09) 1px, transparent 1px)", backgroundSize: "22px 22px" }} />
        <div className="relative max-w-[1480px] mx-auto px-6 pt-10 pb-16">
          <div className="flex items-end justify-between gap-6 flex-wrap">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-[.2em] text-gold mb-3">{eyebrow}</div>
              <h1 className="text-[40px] leading-[1.05] text-white">{title}</h1>
              {sub && <p className="text-white/65 mt-3 max-w-2xl text-[15px]">{sub}</p>}
            </div>
            {action}
          </div>
          {children && <div className="mt-8">{children}</div>}
        </div>
      </section>
    </>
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
  const dot = { good: "#17704F", bad: "#A82E27", warn: "#85590D", info: "#3E5A70", neutral: "#757A8E" }[t];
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

/** Glass KPI tile for use inside the navy band. */
export function Kpi({ label, value, hint, tone, ring }: { label: string; value: React.ReactNode; hint?: string; tone?: "good" | "bad"; ring?: number | null }) {
  const c = tone === "bad" ? "#FF8A80" : tone === "good" ? "#6FE3B4" : "#FFFFFF";
  return (
    <div className="rounded-xl border border-white/12 bg-white/[.06] backdrop-blur px-5 py-4 flex items-center justify-between gap-4">
      <div className="min-w-0">
        <div className="text-[10.5px] font-bold uppercase tracking-[.14em] text-white/55">{label}</div>
        <div className="font-extrabold text-[38px] leading-[1.05] tracking-tight mt-1.5" style={{ color: c, textShadow: tone ? `0 0 24px ${c}55` : undefined }}>{value}</div>
        {hint && <div className="text-[12px] text-white/50 mt-1">{hint}</div>}
      </div>
      {ring != null && (
        <svg width="54" height="54" viewBox="0 0 54 54" className="shrink-0">
          <circle cx="27" cy="27" r="22" fill="none" stroke="rgba(255,255,255,.12)" strokeWidth="6" />
          <circle cx="27" cy="27" r="22" fill="none" stroke="#E0BE70" strokeWidth="6" strokeLinecap="round" strokeDasharray={`${ring * 138.2} 138.2`} transform="rotate(-90 27 27)" />
        </svg>
      )}
    </div>
  );
}
