"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const NAV = [["/rulebook", "Rulebook"], ["/review", "Review"], ["/queue", "Queue"], ["/evals", "Evals"], ["/dashboard", "Dashboard"]];

export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [role, setRole] = useState("creative_lead");
  useEffect(() => setRole(localStorage.getItem("role") || "creative_lead"), []);
  return (
    <div className="max-w-6xl mx-auto px-4">
      <header className="flex items-center justify-between py-4 border-b border-slate-200 mb-6">
        <div className="flex items-center gap-6">
          <span className="font-semibold">Ad Quality Guard</span>
          <nav className="flex gap-4 text-sm">
            {NAV.map(([h, l]) => <Link key={h} href={h} className={path.startsWith(h) ? "font-semibold text-slate-900" : "text-slate-500 hover:text-slate-800"}>{l}</Link>)}
          </nav>
        </div>
        <label className="text-xs text-slate-500">Role{" "}
          <select className="border rounded px-1 py-0.5" value={role} onChange={(e) => { localStorage.setItem("role", e.target.value); location.reload(); }}>
            <option value="creative_lead">creative_lead</option><option value="reviewer">reviewer</option><option value="viewer">viewer</option>
          </select>
        </label>
      </header>
      {children}
    </div>
  );
}

export const verdictColor = (v?: string | null) =>
  v === "pass" || v === "PASS" || v === "APPROVED" ? "bg-green-50 text-green-700 border-green-200"
    : v === "fail" || v === "FAIL" || v === "REJECTED" ? "bg-red-50 text-red-700 border-red-200"
    : "bg-amber-50 text-amber-700 border-amber-200";

export function Chip({ v, children }: { v?: string | null; children?: React.ReactNode }) {
  return <span className={`chip ${verdictColor(v)}`}>{children ?? v}</span>;
}

export function Err({ e }: { e: string }) { return e ? <p className="text-sm text-red-600 my-2">{e}</p> : null; }

export function Highlight({ text, evidence }: { text: string; evidence: (string | null)[] }) {
  const ev = evidence.filter((e): e is string => !!e && text.includes(e));
  if (!ev.length) return <>{text}</>;
  const re = new RegExp("(" + ev.map((e) => e.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")", "g");
  return <>{text.split(re).map((p, i) => ev.includes(p) ? <mark key={i} className="bg-yellow-200 rounded px-0.5">{p}</mark> : <span key={i}>{p}</span>)}</>;
}
