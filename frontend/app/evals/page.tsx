"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Chip, Empty, Err, PageHeader, Stat } from "@/components/Shell";

const pct = (x: number | null | undefined) => (x == null ? "–" : `${(x * 100).toFixed(0)}%`);
const bar = (x: number | null) => x == null ? <span className="text-ink-mute">–</span> :
  <span className="inline-flex items-center gap-2"><span className="w-16 h-1.5 rounded-full bg-sand-200 overflow-hidden"><i className="block h-full rounded-full" style={{ width: `${x * 100}%`, background: x >= 0.9 ? "#1E7A58" : x >= 0.75 ? "#8F6310" : "#B2362E" }} /></span>{pct(x)}</span>;

export default function Evals() {
  const [runs, setRuns] = useState<any[] | null>(null); const [run, setRun] = useState<any>(null); const [cands, setCands] = useState<any[]>([]);
  const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const load = async () => {
    const rs = await api("/evals"); setRuns(rs); setCands(await api("/evals/candidates"));
    if (rs[0]) setRun(await api(`/evals/${rs[0].id}`));
  };
  useEffect(() => { load().catch((e) => setErr(e.message)); }, []);
  const go = async () => { setBusy(true); setErr(""); try { await api("/evals/run", { json: {} }); await load(); } catch (e: any) { setErr(e.message); } setBusy(false); };
  const m = run?.metrics;
  return (
    <>
      <PageHeader eyebrow="Evals" title="How often the judge agrees with people" sub="Every number is measured against human labels. The judge is never graded on its own answers."
        action={<button className="btn-accent" disabled={busy} onClick={go}>{busy ? "Running 50 ads…" : "Run evaluation"}</button>} />
      <Err e={err} />
      {runs === null ? <div className="skeleton h-48" /> : !m ? <Empty title="No evaluation yet" sub="Run the golden set to see per-rule accuracy." /> : <div className="space-y-6">
        {m.provider === "mock" && <div className="rounded-xl bg-warn-bg text-warn px-4 py-3 text-[13px]">Provider is <b>mock</b>, an offline stand-in. These numbers verify the pipeline, not a real model.</div>}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <Stat label="Hard-rule false passes" value={m.hard_false_passes} hint="Must always be 0" tone={m.hard_false_passes ? "bad" : "good"} />
          <Stat label="Verdict agreement" value={pct(m.verdict_agreement)} hint={`${m.n_ads} labelled ads`} />
          <Stat label="Cohen's kappa" value={m.kappa.toFixed(2)} hint="Agreement beyond chance" />
          <Stat label="Cost per ad" value={`$${m.cost_per_ad_usd.toFixed(4)}`} hint={`Strong model on ${pct(m.escalation_rate_strong)} of ads`} />
          <Stat label="Latency p50 · p95" value={`${m.latency_p50_ms} · ${m.latency_p95_ms}`} hint="milliseconds per ad" />
        </div>
        <div className="card !p-0 overflow-hidden"><table className="w-full">
          <thead className="bg-sand-50"><tr><th className="th pl-5">Rule</th><th className="th">Kind</th><th className="th">Ads</th><th className="th">Precision</th><th className="th">Recall</th><th className="th">Agreement</th><th className="th pr-5">Unsure</th></tr></thead>
          <tbody>{Object.entries(run.per_rule).map(([id, c]: any) => <tr key={id} className="border-t border-sand-200"><td className="py-2.5 pl-5 font-mono text-[12px]">{id}</td><td className="capitalize text-ink-soft">{c.kind}</td><td>{c.n}</td><td>{bar(c.precision)}</td><td>{bar(c.recall)}</td><td>{bar(c.agreement)}</td><td className="pr-5">{c.unsure}</td></tr>)}</tbody></table></div>
        <div className="grid lg:grid-cols-[1.4fr_1fr] gap-6">
          <div className="card"><h3 className="text-[18px] mb-3">Disagreements <span className="text-ink-mute font-sans text-[14px]">({m.disagreements.length})</span></h3>
            {m.disagreements.length === 0 ? <p className="text-ink-mute">None. The judge matched every label.</p> : m.disagreements.map((d: any, i: number) => (
              <div key={i} className="border-t border-sand-200 py-2.5 text-[13px]"><span className="font-mono text-[12px] mr-2">{d.ad_id} · {d.rule_id}</span>expected <Chip v={d.expected} /> got <Chip v={d.predicted} />
                <div className="text-ink-mute mt-1">{d.reason} {d.evidence && <mark className="bg-[#FFE9A8] rounded px-1">{d.evidence}</mark>}</div></div>))}</div>
          <div className="card"><h3 className="text-[18px] mb-4">Run history</h3>
            <div className="flex items-end gap-1.5 h-28">{[...runs].reverse().map((r) => <div key={r.id} title={`${pct(r.metrics.verdict_agreement)} · rulebook v${r.rulebook_version}`} className="flex-1 max-w-6 bg-cloud-500/80 hover:bg-cloud-600 rounded-t-md" style={{ height: `${Math.max(4, r.metrics.verdict_agreement * 100)}%` }} />)}</div>
            <p className="text-[12px] text-ink-mute mt-2">Agreement per run, oldest to newest · prompts {run.prompt_version}</p></div>
        </div>
      </div>}
      <div className="card mt-6"><h3 className="text-[18px] mb-1">Candidate labels from overrides</h3><p className="text-[13px] text-ink-mute mb-3">Reviewer overrides become golden-set candidates only after the lead accepts them.</p>
        {cands.length === 0 ? <p className="text-ink-mute text-[13px]">No overrides yet.</p> : cands.map((c) => <div key={c.id} className="border-t border-sand-200 py-2.5 flex gap-3 items-center text-[13px]"><span className="flex-1">{c.payload.headline} <span className="text-ink-mute">· expected {JSON.stringify(c.expected)}</span></span>
          {["accept", "dismiss"].map((a) => <button key={a} className="btn-ghost capitalize" onClick={async () => { await api(`/evals/candidates/${c.id}/${a}`, { method: "POST" }); load(); }}>{a}</button>)}</div>)}</div>
    </>
  );
}
