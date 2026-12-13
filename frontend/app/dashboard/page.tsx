"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Chip, Err, PageHeader, Stat } from "@/components/Shell";

const pct = (x: number | null) => (x == null ? "–" : `${(x * 100).toFixed(0)}%`);

export default function Dashboard() {
  const [d, setD] = useState<any>(null); const [err, setErr] = useState("");
  const load = () => api("/metrics/dashboard").then(setD).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);
  if (!d) return <><PageHeader eyebrow="Impact" title="Is it _working?_" /><Err e={err} /><div className="skeleton h-40" /></>;
  const tiles: [string, string, string][] = [
    ["First-pass rate", pct(d.first_pass_rate), `Ads passing on attempt 0. Baseline from human labels: ${pct(d.baseline.first_pass_rate)}`],
    ["Revision rounds", d.avg_revision_rounds?.toFixed(2) ?? "–", `Per approved ad. Baseline: ${d.baseline.avg_revision_rounds.toFixed(2)}`],
    ["Time to approval", d.time_to_approval_s != null ? `${d.time_to_approval_s.toFixed(0)}s` : "–", "Submit to approve"],
    ["Override rate", pct(d.override_rate), "Overrides per reviewed ad. Target under 15%"],
    ["Cost per ad", d.cost_per_ad_usd != null ? `$${d.cost_per_ad_usd.toFixed(4)}` : "–", "Token usage × model prices"],
    ["Latency p50 · p95", `${d.latency_p50_ms} · ${d.latency_p95_ms}`, "Milliseconds, before the human step"],
    ["Escalation to human", pct(d.escalation_rate), "Reviews that ended in needs-human"],
    ["Reviews", String(d.n_reviews), "Completed pipeline runs"],
  ];
  const s = d.decision_rule.state;
  return (
    <>
      <PageHeader eyebrow="Impact" title="Is it _working?_" sub="Measured against the baseline derived from your human labels." />
      <Err e={err} />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{tiles.map(([k, v, t]) => <Stat key={k} label={k} value={v} hint={t} />)}</div>
      <div className="grid lg:grid-cols-2 gap-6 mt-6">
        <div className="card"><div className="label">Decision rule</div>
          <div className="flex items-center gap-3 mb-2"><h2 className="text-[26px]">{s === "INSUFFICIENT_DATA" ? "Not enough data yet" : s[0] + s.slice(1).toLowerCase()}</h2><Chip tone={s === "EXPAND" ? "good" : s === "STOP" ? "bad" : "warn"}>{s.replace("_", " ").toLowerCase()}</Chip></div>
          <p className="text-ink-soft">{d.decision_rule.text}</p><p className="text-[12.5px] text-ink-mute mt-2">Improvement cycles so far: {d.decision_rule.improvement_cycles}</p></div>
        <div className="card"><div className="flex items-center justify-between mb-2"><div className="label !mb-0">Weekly summary</div>
          <button className="btn-ghost" onClick={() => api("/reports/weekly", { method: "POST" }).then(load).catch((e) => setErr(e.message))}>Generate</button></div>
          <p className="text-ink-soft">{d.weekly_report?.summary ?? "No report yet. Generate one to see top failing rules and override patterns."}</p></div>
      </div>
    </>
  );
}
