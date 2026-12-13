"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const NAV: [string, string][] = [["/overview", "Home"], ["/review", "Check an ad"], ["/queue", "Waiting for you"], ["/rulebook", "Rules"]];
const ADMIN: [string, string][] = [["/dashboard", "Impact"], ["/evals", "Accuracy"], ["/workflow", "How it works"]];
const ROLES: [string, string][] = [["creative_lead", "Creative lead"], ["reviewer", "Reviewer"], ["viewer", "Viewer"]];

function Mark() {
  return (
    <span className="w-[38px] h-[38px] rounded-full border border-white/70 grid place-items-center font-mono text-[11px] tracking-wider">AQ</span>
  );
}

export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [role, setRole] = useState("creative_lead");
  useEffect(() => setRole(localStorage.getItem("role") || "creative_lead"), []);
  return (
    <div className="min-h-screen overflow-x-hidden">
      <header className="bg-[#060708] text-white sticky top-0 z-30 border-b border-white/10">
        <div className="max-w-[1480px] mx-auto px-6 h-[60px] flex items-center gap-8">
          <Link href="/" className="flex items-center gap-3 shrink-0">
            <Mark />
            <div className="leading-none"><div className="font-display font-bold text-[16px] tracking-[-0.03em] uppercase">Driftwell</div><div className="font-mono text-[9.5px] tracking-[.2em] uppercase text-white/45 mt-1">Ad Quality Guard</div></div>
          </Link>
          <nav className="flex gap-1 font-mono text-[11.5px] uppercase tracking-[.08em] overflow-x-auto h-full items-stretch">
            {NAV.map(([h, l], i) => {
              const on = h === "/overview" ? path === "/" || path.startsWith(h) : path.startsWith(h);
              return <Link key={h} href={h === "/overview" ? "/" : h} className={`px-3.5 flex items-center relative transition ${on ? "text-white" : "text-white/60 hover:text-white"}`}><span className="text-white/35 mr-1.5">{String(i + 1).padStart(2, "0")}</span>{l}{on && <i className="absolute left-3 right-3 bottom-0 h-[2px] bg-gold" />}</Link>;
            })}
            {role === "creative_lead" && <span className="ml-3 pl-4 border-l border-white/15 flex items-stretch">{ADMIN.map(([h, l]) => <Link key={h} href={h} className={`px-3 flex items-center relative normal-case tracking-normal text-[12px] ${path.startsWith(h) ? "text-white" : "text-white/40 hover:text-white"}`}>{l}{path.startsWith(h) && <i className="absolute left-3 right-3 bottom-0 h-[2px] bg-gold" />}</Link>)}</span>}
          </nav>
          <div className="ml-auto hidden md:flex items-center gap-3">
            <span className="hidden lg:flex items-center gap-1.5 text-[11.5px] text-white/60"><i className="w-1.5 h-1.5 rounded-full bg-[#3DD9A0] shadow-[0_0_8px_#3DD9A0]" />Live</span>
            <select className="bg-[#14181B] text-white text-[12.5px] rounded-md px-2.5 py-1.5 border border-white/15 focus:outline-none hover:bg-[#1D2226] [color-scheme:dark]" value={role}
              onChange={(e) => { localStorage.setItem("role", e.target.value); location.reload(); }}>
              {ROLES.map(([r, l]) => <option key={r} value={r} className="bg-[#14181B] text-white">{l}</option>)}
            </select>
          </div>
        </div>
      </header>
      <main className="max-w-[1480px] mx-auto px-6 pb-16">{children}</main>
    </div>
  );
}

/** Full-bleed navy band that opens every page. Children (e.g. KPI tiles) sit inside the band. */
/** *word* renders teal, _word_ renders italic serif (matches the portfolio typography). */
function accent(t: string) {
  return t.split(/(\*[^*]+\*|_[^_]+_)/).map((p, i) =>
    p.startsWith("*") ? <span key={i} className="text-gold">{p.slice(1, -1)}</span>
    : p.startsWith("_") ? <em key={i} className="font-serif font-normal italic tracking-[-0.01em] text-gold pr-1">{p.slice(1, -1)}</em> : <span key={i}>{p}</span>);
}

export function PageHeader({ eyebrow, title, sub, action, children }: { eyebrow: string; title: string; sub?: string; action?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <>
      <section className="relative bg-[#060708] text-white overflow-hidden w-screen left-1/2 -translate-x-1/2 mb-8">
        <div className="absolute inset-0 pointer-events-none" style={{ background: "radial-gradient(800px 320px at 90% -30%, rgba(25,211,163,.16), transparent 60%)" }} />
        <div className="absolute inset-0 pointer-events-none opacity-[.35]" style={{ backgroundImage: "radial-gradient(rgba(255,255,255,.09) 1px, transparent 1px)", backgroundSize: "22px 22px" }} />
        <div className="relative max-w-[1480px] mx-auto px-6 pt-14 pb-14">
          <div className="flex items-end justify-between gap-6 flex-wrap">
            <div>
              <div className="font-mono text-[11.5px] uppercase tracking-[.18em] text-white/55 mb-5"><span className="text-gold">(</span>{eyebrow}<span className="text-gold">)</span></div>
              <h1 className="text-[56px] leading-[0.98] text-white font-semibold tracking-[-0.045em] max-w-4xl">{accent(title)}</h1>
              {sub && <p className="text-white/60 mt-5 max-w-2xl text-[16px] leading-relaxed">{sub}</p>}
            </div>
            {action}
          </div>
          {children && <div className="mt-12 border-t border-white/12">{children}</div>}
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

/** KPI cell for the black band: hairline-divided like a spec sheet. */
export function Kpi({ label, value, hint, tone, ring, index }: { label: string; value: React.ReactNode; hint?: string; tone?: "good" | "bad"; ring?: number | null; index?: string }) {
  const c = tone === "bad" ? "#FF7A6E" : tone === "good" ? "#19D3A3" : "#FFFFFF";
  return (
    <div className="px-6 py-6 border-white/12 [&:not(:first-child)]:lg:border-l flex items-start justify-between gap-4">
      <div className="min-w-0">
        <div className="font-mono text-[10.5px] uppercase tracking-[.16em] text-white/45">{index && <span className="text-gold mr-2">{index}</span>}{label}</div>
        <div className="font-display font-semibold text-[52px] leading-[1] tracking-[-0.045em] mt-4" style={{ color: c }}>{value}</div>
        {hint && <div className="text-[12.5px] text-white/45 mt-3">{hint}</div>}
      </div>
      {ring != null && (
        <svg width="46" height="46" viewBox="0 0 54 54" className="shrink-0 mt-1">
          <circle cx="27" cy="27" r="22" fill="none" stroke="rgba(255,255,255,.12)" strokeWidth="4" />
          <circle cx="27" cy="27" r="22" fill="none" stroke="#19D3A3" strokeWidth="4" strokeLinecap="round" strokeDasharray={`${ring * 138.2} 138.2`} transform="rotate(-90 27 27)" />
        </svg>
      )}
    </div>
  );
}
