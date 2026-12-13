"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Err } from "@/components/Shell";

const pct = (x: number | null) => (x == null ? "–" : `${(x * 100).toFixed(0)}%`);

export default function Dashboard() {
  const [d, setD] = useState<any>(null); const [err, setErr] = useState("");
  const load = () => api("/metrics/dashboard").then(setD).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);
  if (!d) return <Err e={err} />;
  const tiles: [string, string, string][] = [
    ["First-pass rate", pct(d.first_pass_rate), `Ads passing on attempt 0. Baseline from human labels: ${pct(d.baseline.first_pass_rate)}`],
    ["Avg revision rounds", d.avg_revision_rounds?.toFixed(2) ?? "–", `Rewrites per approved ad. Baseline: ${d.baseline.avg_revision_rounds.toFixed(2)}`],
    ["Time to approval", d.time_to_approval_s != null ? `${d.time_to_approval_s.toFixed(0)} s` : "–", "Submit → approve"],
    ["Override rate", pct(d.override_rate), "Overrides / reviewed ads. Target < 15%"],
    ["Cost / ad", d.cost_per_ad_usd != null ? `$${d.cost_per_ad_usd.toFixed(4)}` : "–", "From token usage x model prices"],
    ["Latency p50 / p95", `${d.latency_p50_ms} / ${d.latency_p95_ms} ms`, "End-to-end per review before human step"],
    ["Escalation to human", pct(d.escalation_rate), "Reviews ending in NEEDS_HUMAN"],
    ["Reviews", String(d.n_reviews), "Completed pipeline runs"],
  ];
  return (
    <div className="space-y-4"><Err e={err} />
      <h2 className="font-semibold">Impact vs baseline</h2>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">{tiles.map(([k, v, t]) => <div key={k} className="card" title={t}><div className="text-xs text-slate-500">{k}</div><div className="text-2xl font-semibold">{v}</div><div className="text-xs text-slate-400 mt-1">{t}</div></div>)}</div>
      <div className="card"><div className="text-xs text-slate-500">Decision rule</div>
        <div className="text-lg font-semibold">{d.decision_rule.state.replace("_", " ")}</div><p className="text-sm text-slate-600">{d.decision_rule.text}</p></div>
      <div className="card"><div className="flex items-center justify-between"><h3 className="font-semibold text-sm">Weekly summary</h3>
        <button className="btn-ghost" onClick={() => api("/reports/weekly", { method: "POST" }).then(load).catch((e) => setErr(e.message))}>Generate</button></div>
        <p className="text-sm mt-2">{d.weekly_report?.summary ?? "No report yet."}</p></div>
    </div>
  );
}
