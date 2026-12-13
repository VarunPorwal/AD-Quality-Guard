"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const NAV: [string, string, string][] = [
  ["/review", "Review", "M4 6h16M4 12h10M4 18h7"],
  ["/queue", "Queue", "M5 7h14M5 12h14M5 17h9"],
  ["/rulebook", "Rulebook", "M6 4h11a1 1 0 0 1 1 1v14l-3-2-3 2-3-2-3 2V5a1 1 0 0 1 1-1z"],
  ["/evals", "Evals", "M5 19V9m7 10V5m7 14v-7"],
  ["/dashboard", "Impact", "M4 16l5-5 4 4 7-8"],
];
const ROLES: [string, string][] = [["creative_lead", "Lead"], ["reviewer", "Reviewer"], ["viewer", "Viewer"]];

function Mark() {
  return (
    <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden>
      <rect width="32" height="32" rx="10" fill="#101B33" />
      <circle cx="12.5" cy="17" r="5.5" fill="#E0EAFF" /><circle cx="19.5" cy="15" r="6.5" fill="#fff" /><circle cx="22" cy="19" r="4" fill="#4A72E8" />
    </svg>
  );
}

export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [role, setRole] = useState("creative_lead");
  useEffect(() => setRole(localStorage.getItem("role") || "creative_lead"), []);
  const pick = (r: string) => { localStorage.setItem("role", r); location.reload(); };
  return (
    <div className="min-h-screen md:grid md:grid-cols-[248px_1fr]">
      <aside className="md:sticky md:top-0 md:h-screen flex md:flex-col gap-4 md:gap-0 items-center md:items-stretch justify-between md:justify-start px-5 py-4 md:py-7 border-b md:border-b-0 md:border-r border-sand-200 bg-sand-50">
        <div className="flex items-center gap-3 md:mb-10">
          <Mark />
          <div className="leading-tight"><div className="font-display text-[17px]">Driftwell</div><div className="text-[11px] tracking-[.12em] uppercase text-ink-mute">Ad Quality Guard</div></div>
        </div>
        <nav className="flex md:flex-col gap-1 text-[14px]">
          {NAV.map(([h, l, d]) => {
            const on = path.startsWith(h);
            return (
              <Link key={h} href={h} className={`flex items-center gap-3 rounded-xl px-3 py-2 transition ${on ? "bg-white shadow-soft text-ink font-medium" : "text-ink-soft hover:bg-white/70"}`}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={on ? "#3A5FD0" : "currentColor"} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
                <span className="hidden sm:inline">{l}</span>
              </Link>
            );
          })}
        </nav>
        <div className="hidden md:block mt-auto">
          <div className="label">Signed in as</div>
          <div className="grid grid-cols-3 bg-sand-200/70 rounded-full p-1 text-[12px]">
            {ROLES.map(([r, l]) => <button key={r} onClick={() => pick(r)} className={`rounded-full py-1.5 transition ${role === r ? "bg-white shadow-soft font-medium" : "text-ink-mute hover:text-ink"}`}>{l}</button>)}
          </div>
          <p className="text-[11px] text-ink-mute mt-3 leading-snug">Model proposes, code decides, a person approves.</p>
        </div>
      </aside>
      <main className="px-5 md:px-12 py-8 md:py-12 max-w-[1180px] w-full">{children}</main>
    </div>
  );
}

export function PageHeader({ eyebrow, title, sub, action }: { eyebrow: string; title: string; sub?: string; action?: React.ReactNode }) {
  return (
    <div className="flex items-end justify-between gap-6 mb-8">
      <div><div className="eyebrow mb-2">{eyebrow}</div><h1 className="text-[34px] leading-[1.1]">{title}</h1>{sub && <p className="text-ink-soft mt-2 max-w-xl">{sub}</p>}</div>
      {action}
    </div>
  );
}

const TONE: Record<string, string> = {
  good: "bg-ok-bg text-ok", bad: "bg-bad-bg text-bad", warn: "bg-warn-bg text-warn", neutral: "bg-sand-200 text-ink-soft", info: "bg-cloud-100 text-cloud-700",
};
export const toneOf = (v?: string | null) =>
  ["pass", "PASS", "APPROVED", "ACTIVE", "ACCEPTED"].includes(v ?? "") ? "good"
  : ["fail", "FAIL", "REJECTED"].includes(v ?? "") ? "bad"
  : ["unsure", "UNSURE", "NEEDS_HUMAN", "DRAFT"].includes(v ?? "") ? "warn"
  : ["AWAITING_APPROVAL"].includes(v ?? "") ? "info" : "neutral";

export function Chip({ v, tone, children }: { v?: string | null; tone?: string; children?: React.ReactNode }) {
  const t = tone ?? toneOf(v);
  const dot = { good: "#1E7A58", bad: "#B2362E", warn: "#8F6310", info: "#3A5FD0", neutral: "#6F778A" }[t];
  return <span className={`pill ${TONE[t]}`}><i className="w-1.5 h-1.5 rounded-full" style={{ background: dot }} />{children ?? v}</span>;
}

export function Err({ e }: { e: string }) {
  return e ? <div className="rounded-xl border border-bad/20 bg-bad-bg text-bad px-4 py-3 text-[13px] my-3">{e}</div> : null;
}

export function Empty({ title, sub }: { title: string; sub?: string }) {
  return <div className="card-flat text-center py-12"><div className="font-display text-lg">{title}</div>{sub && <p className="text-ink-mute mt-1 max-w-sm mx-auto">{sub}</p>}</div>;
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
      <div className={`font-display text-[30px] leading-none ${tone === "bad" ? "text-bad" : tone === "good" ? "text-ok" : ""}`}>{value}</div>
      {hint && <div className="text-[11.5px] text-ink-mute mt-2 leading-snug">{hint}</div>}
    </div>
  );
}
