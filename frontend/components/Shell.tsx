"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const NAV: [string, string][] = [["/overview", "Overview"], ["/review", "Review"], ["/workflow", "Workflow"], ["/queue", "Queue"], ["/rulebook", "Rulebook"], ["/evals", "Evals"], ["/dashboard", "Impact"]];
const ROLES: [string, string][] = [["creative_lead", "Lead"], ["reviewer", "Reviewer"], ["viewer", "Viewer"]];

function Mark() {
  return (
    <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden>
      <rect width="32" height="32" rx="7" fill="#E0BE70" />
      <circle cx="12.5" cy="17" r="5.5" fill="#2B2F44" /><circle cx="19.5" cy="15" r="6.5" fill="#fff" /><circle cx="22" cy="19" r="4" fill="#2B2F44" />
    </svg>
  );
}

export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [role, setRole] = useState("creative_lead");
  useEffect(() => setRole(localStorage.getItem("role") || "creative_lead"), []);
  return (
    <div className="min-h-screen">
      <header className="bg-ink-nav text-white sticky top-0 z-30 border-b-[3px] border-gold">
        <div className="max-w-[1480px] mx-auto px-6 h-16 flex items-center gap-8">
          <Link href="/" className="flex items-center gap-3 shrink-0">
            <Mark />
            <div className="leading-none"><div className="font-extrabold text-[17px] tracking-tight">Driftwell</div><div className="text-[10px] tracking-[.2em] uppercase text-white/60 mt-1">Ad Quality Guard</div></div>
          </Link>
          <nav className="flex gap-1 text-[13.5px] font-semibold overflow-x-auto">
            {NAV.map(([h, l]) => (
              <Link key={h} href={h === "/overview" ? "/" : h} className={`px-3.5 py-2 rounded-md transition ${(h === "/overview" ? path === "/" || path.startsWith(h) : path.startsWith(h)) ? "bg-white/12 text-white shadow-[inset_0_-2px_0_#E0BE70]" : "text-white/65 hover:text-white hover:bg-white/8"}`}>{l}</Link>
            ))}
          </nav>
          <div className="ml-auto hidden md:flex items-center gap-2 text-[11px] uppercase tracking-[.12em] text-white/50">
            Role
            <select className="bg-white/10 text-white text-[12.5px] normal-case tracking-normal rounded-md px-2 py-1.5 border border-white/15 focus:outline-none" value={role}
              onChange={(e) => { localStorage.setItem("role", e.target.value); location.reload(); }}>
              {ROLES.map(([r, l]) => <option key={r} value={r} className="text-ink">{l}</option>)}
            </select>
          </div>
        </div>
      </header>
      <main className="max-w-[1480px] mx-auto px-6 py-10">{children}</main>
    </div>
  );
}

export function PageHeader({ eyebrow, title, sub, action }: { eyebrow: string; title: string; sub?: string; action?: React.ReactNode }) {
  return (
    <div className="flex items-end justify-between gap-6 mb-8">
      <div><div className="text-[11px] font-bold uppercase tracking-[.16em] text-cloud-700 mb-2">{eyebrow}</div><h1 className="text-[36px] leading-[1.08]">{title}</h1>{sub && <p className="text-ink-soft mt-2 max-w-xl">{sub}</p>}</div>
      {action}
    </div>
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
  const dot = { good: "#1E7A58", bad: "#B2362E", warn: "#8F6310", info: "#3E5A70", neutral: "#6F778A" }[t];
  return <span className={`pill ${TONE[t]}`}><i className="w-1.5 h-1.5 rounded-full" style={{ background: dot }} />{children ?? v}</span>;
}

export function Err({ e }: { e: string }) {
  return e ? <div className="rounded-xl border border-bad/20 bg-bad-bg text-bad px-4 py-3 text-[13px] my-3">{e}</div> : null;
}

export function Empty({ title, sub }: { title: string; sub?: string }) {
  return <div className="card-flat text-center py-12"><div className="font-extrabold text-lg">{title}</div>{sub && <p className="text-ink-mute mt-1 max-w-sm mx-auto">{sub}</p>}</div>;
}

export function Highlight({ text, evidence }: { text: string; evidence: (string | null)[] }) {
  const ev = evidence.filter((e): e is string => !!e && text.includes(e));
  if (!ev.length) return <>{text}</>;
  const re = new RegExp("(" + ev.map((e) => e.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")", "g");
  return <>{text.split(re).map((p, i) => ev.includes(p) ? <mark key={i} className="bg-[#FFE9A8] text-ink rounded px-0.5 [box-decoration-break:clone]">{p}</mark> : <span key={i}>{p}</span>)}</>;
}

export function Stat({ label, value, hint, tone }: { label: string; value: React.ReactNode; hint?: string; tone?: "good" | "bad" }) {
  return (
    <div className={`card !p-4 ${tone === "bad" ? "!border-bad/40" : ""}`} title={hint}>
      <div className="label !mb-2">{label}</div>
      <div className={`font-extrabold text-[30px] tracking-tight leading-none ${tone === "bad" ? "text-bad" : tone === "good" ? "text-ok" : ""}`}>{value}</div>
      {hint && <div className="text-[11.5px] text-ink-mute mt-2 leading-snug">{hint}</div>}
    </div>
  );
}
