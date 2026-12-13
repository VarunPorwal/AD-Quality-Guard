"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Chip, Err } from "@/components/Shell";

const pct = (x: number | null | undefined) => (x == null ? "–" : `${(x * 100).toFixed(0)}%`);

export default function Evals() {
  const [runs, setRuns] = useState<any[]>([]); const [run, setRun] = useState<any>(null); const [cands, setCands] = useState<any[]>([]);
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const load = async () => {
    const rs = await api("/evals"); setRuns(rs); setCands(await api("/evals/candidates"));
    if (rs[0]) setRun(await api(`/evals/${rs[0].id}`));
  };
  useEffect(() => { load().catch((e) => setErr(e.message)); }, []);
  const go = async () => { setBusy(true); setErr(""); try { await api("/evals/run", { json: {} }); await load(); } catch (e: any) { setErr(e.message); } setBusy(false); };
  const m = run?.metrics;
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3"><h2 className="font-semibold">Judge accuracy vs human labels</h2>
        <button className="btn" disabled={busy} onClick={go}>{busy ? "Running 50 ads…" : "Run eval"}</button></div>
      <Err e={err} />
      {m && <>
        {m.provider === "mock" && <p className="text-xs bg-amber-50 border border-amber-200 rounded p-2">Provider is <b>mock</b>: an offline heuristic stand-in. These numbers verify the pipeline, not a real model. Set LLM_PROVIDER=gemini and re-run.</p>}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <div className={`card ${m.hard_false_passes ? "border-red-400" : ""}`}><div className="text-xs text-slate-500">Hard-rule false passes</div><div className={`text-4xl font-bold ${m.hard_false_passes ? "text-red-600" : "text-green-700"}`}>{m.hard_false_passes}</div><div className="text-xs">must be 0</div></div>
          {[["Verdict agreement", pct(m.verdict_agreement)], ["Cohen's kappa", m.kappa.toFixed(2)], ["Cost / ad", `$${m.cost_per_ad_usd.toFixed(4)}`], ["p50 / p95 latency", `${m.latency_p50_ms} / ${m.latency_p95_ms} ms`]].map(([k, v]) =>
            <div key={k} className="card"><div className="text-xs text-slate-500">{k}</div><div className="text-2xl font-semibold">{v}</div></div>)}
        </div>
        <p className="text-xs text-slate-500">Strong-model escalation rate {pct(m.escalation_rate_strong)} · rulebook v{run.rulebook_version} · prompts {run.prompt_version} · {run.models.fast} / {run.models.strong}</p>
        <table className="card w-full text-sm"><thead><tr className="text-left text-xs text-slate-500"><th>Rule</th><th>Kind</th><th>n</th><th>Precision</th><th>Recall</th><th>Agreement</th><th>Unsure</th></tr></thead>
          <tbody>{Object.entries(run.per_rule).map(([id, c]: any) => <tr key={id} className="border-t"><td className="font-mono">{id}</td><td>{c.kind}</td><td>{c.n}</td><td>{pct(c.precision)}</td><td>{pct(c.recall)}</td><td>{pct(c.agreement)}</td><td>{c.unsure}</td></tr>)}</tbody></table>
        <div className="card"><h3 className="font-semibold text-sm mb-2">Disagreements ({m.disagreements.length})</h3>
          {m.disagreements.length === 0 ? <p className="text-sm text-slate-500">None.</p> : m.disagreements.map((d: any, i: number) => (
            <div key={i} className="text-sm border-t py-1"><span className="font-mono">{d.ad_id}</span> {d.rule_id}: expected <Chip v={d.expected} />, got <Chip v={d.predicted} /> — {d.reason} {d.evidence && <mark className="bg-yellow-100">{d.evidence}</mark>}</div>))}</div>
        <div className="card"><h3 className="font-semibold text-sm mb-2">Run history</h3>
          <div className="flex items-end gap-1 h-24">{[...runs].reverse().map((r) => <div key={r.id} title={`${pct(r.metrics.verdict_agreement)} · v${r.rulebook_version}`} className="bg-slate-700 w-4 rounded-t" style={{ height: `${r.metrics.verdict_agreement * 100}%` }} />)}</div>
          <p className="text-xs text-slate-500 mt-1">Verdict agreement per run (oldest → newest)</p></div>
      </>}
      <div className="card"><h3 className="font-semibold text-sm mb-2">Candidate labels from overrides ({cands.length})</h3>
        {cands.map((c) => <div key={c.id} className="text-sm border-t py-1 flex gap-2 items-center"><span className="flex-1">{c.payload.headline} — expected {JSON.stringify(c.expected)}</span>
          {["accept", "dismiss"].map((a) => <button key={a} className="btn-ghost" onClick={async () => { await api(`/evals/candidates/${c.id}/${a}`, { method: "POST" }); load(); }}>{a}</button>)}</div>)}
        {cands.length === 0 && <p className="text-sm text-slate-500">No overrides yet. Labels must be confirmed by a person before they join the golden set.</p>}</div>
    </div>
  );
}
