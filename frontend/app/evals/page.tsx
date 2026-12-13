"use client";
import { useEffect, useState } from "react";
import { useRuleNames } from "@/lib/rules";
import { api } from "@/lib/api";
import { Chip, Empty, Err, PageHeader, Stat } from "@/components/Shell";

const pct = (x: number | null | undefined) => (x == null ? "–" : `${(x * 100).toFixed(0)}%`);
const bar = (x: number | null) => x == null ? <span className="text-ink-mute">–</span> :
  <span className="inline-flex items-center gap-2"><span className="w-16 h-1.5 rounded-full bg-sand-200 overflow-hidden"><i className="block h-full rounded-full" style={{ width: `${x * 100}%`, background: x >= 0.9 ? "#1E7A58" : x >= 0.75 ? "#8F6310" : "#B2362E" }} /></span>{pct(x)}</span>;

export default function Evals() {
  const name = useRuleNames();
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
      <PageHeader eyebrow="Accuracy" title="How often the checker agrees with your team" sub="We test the checker on ads your team has already judged. It never grades its own answers."
        action={<button className="btn-accent" disabled={busy} onClick={go}>{busy ? "Testing 50 ads…" : "Run the test again"}</button>} />
      <Err e={err} />
      {runs === null ? <div className="skeleton h-48" /> : !m ? <Empty title="No evaluation yet" sub="Run the golden set to see per-rule accuracy." /> : <div className="space-y-6">
        {m.provider === "mock" && <div className="rounded-xl bg-warn-bg text-warn px-4 py-3 text-[13px]">Provider is <b>mock</b>, an offline stand-in. These numbers verify the pipeline, not a real model.</div>}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Stat label="Rule-breaking ads let through" value={m.hard_false_passes} hint="Should always be 0" tone={m.hard_false_passes ? "bad" : "good"} />
          <Stat label="Matches your team" value={pct(m.verdict_agreement)} hint={`on ${m.n_ads} test ads`} />
          
          <Stat label="Cost per ad" value={`$${m.cost_per_ad_usd.toFixed(4)}`} hint="to check one ad" />
          <Stat label="Time per ad" value={`${(m.latency_p50_ms / 1000).toFixed(1)}s`} hint="typical" />
        </div>
        <RuleBars per={run.per_rule} name={name} />
        <div className="grid lg:grid-cols-[1.4fr_1fr] gap-6">
          <div className="card"><h3 className="text-[18px] mb-3">Where it disagreed <span className="text-ink-mute font-sans text-[14px]">({m.disagreements.length})</span></h3>
            {m.disagreements.length === 0 ? <p className="text-ink-mute">None. The checker matched your team on every ad.</p> : m.disagreements.map((d: any, i: number) => (
              <div key={i} className="border-t border-sand-200 py-2.5 text-[13px]"><span className="font-semibold text-[14px] mr-1">{name(d.rule_id)}</span><span className="text-ink-mute">· your team said</span> <Chip v={d.expected} /> <span className="text-ink-mute">checker said</span> <Chip v={d.predicted} />
                <div className="text-ink-mute mt-1">{d.reason} {d.evidence && <mark className="bg-[#FFE9A8] rounded px-1">{d.evidence}</mark>}</div></div>))}</div>
          <div className="card"><div className="flex items-center justify-between mb-4"><h3 className="text-[18px]">Past tests</h3><a href="/activity" className="link text-[14px]">Full activity log</a></div>
            <div className="flex items-end gap-1.5 h-28">{[...runs].reverse().map((r) => <div key={r.id} title={`${pct(r.metrics.verdict_agreement)} · rulebook v${r.rulebook_version}`} className="flex-1 max-w-6 bg-mist-300 hover:bg-[#2B2F44] rounded-t-md" style={{ height: `${Math.max(4, r.metrics.verdict_agreement * 100)}%` }} />)}</div>
            <p className="text-[13px] text-ink-mute mt-2">Share of ads matched in each test, oldest to newest.</p></div>
        </div>
      </div>}
      <div className="card mt-6"><h3 className="text-[18px] mb-1">Reviewer feedback to learn from</h3><p className="text-[13px] text-ink-mute mb-3">When a reviewer says a result was wrong, it appears here. Accept it to add it to the test ads.</p>
        {cands.length === 0 ? <p className="text-ink-mute text-[13px]">No feedback yet.</p> : cands.map((c) => <div key={c.id} className="border-t border-sand-200 py-2.5 flex gap-3 items-center text-[13px]"><span className="flex-1">{c.payload.headline} <span className="text-ink-mute">· expected {JSON.stringify(c.expected)}</span></span>
          {["accept", "dismiss"].map((a) => <button key={a} className="btn-ghost capitalize" onClick={async () => { await api(`/evals/candidates/${c.id}/${a}`, { method: "POST" }); load(); }}>{a}</button>)}</div>)}</div>
    </>
  );
}

function RuleBars({ per, name }: { per: Record<string, any>; name: (id: string) => string }) {
  const [hov, setHov] = useState<string | null>(null);
  const rows = Object.entries(per).sort((a: any, b: any) => (a[1].agreement ?? 2) - (b[1].agreement ?? 2));
  const h: any = hov ? per[hov] : null;
  const col = (a: number | null) => (a == null ? "#CFCBC2" : a >= 0.95 ? "#2E7D4F" : a >= 0.85 ? "#C79A3E" : "#B03A2E");
  return (
    <div className="card">
      <div className="flex items-end justify-between flex-wrap gap-2 mb-4">
        <div><h3 className="text-[18px]">How well each rule is checked</h3><p className="text-[13px] text-ink-mute">Share of test ads where the tool matched your team. Weakest rules first. Hover a bar for detail.</p></div>
        <div className="text-[13px] h-5 text-ink-soft">{h ? `${name(hov!)}: ${Math.round((h.agreement ?? 0) * 100)}% matched · ${h.n} ads tested${h.unsure ? ` · ${h.unsure} unsure` : ""}` : ""}</div>
      </div>
      <ul className="space-y-1.5">
        {rows.map(([id, c]: any) => (
          <li key={id} onMouseEnter={() => setHov(id)} onMouseLeave={() => setHov(null)} className="flex items-center gap-3 rounded-md px-2 py-1 hover:bg-sand-100 cursor-default">
            <span className="w-64 shrink-0 text-[13.5px] truncate">{name(id)}</span>
            <span className="flex-1 h-3 rounded-full bg-sand-200 overflow-hidden"><i className="block h-full rounded-full transition-all" style={{ width: `${(c.agreement ?? 0) * 100}%`, background: col(c.agreement) }} /></span>
            <span className="w-10 text-right text-[13px] font-semibold tabular-nums">{c.agreement == null ? "–" : Math.round(c.agreement * 100) + "%"}</span>
          </li>))}
      </ul>
    </div>
  );
}
