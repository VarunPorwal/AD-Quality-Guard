"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Err, PageHeader } from "@/components/Shell";

const pct = (x: number | null | undefined) => (x == null ? "–" : `${Math.round(x * 100)}%`);

/** Before vs now, as two bars; hover shows the exact value. */
function Compare({ title, sub, before, now, fmt, better }: { title: string; sub: string; before: number | null; now: number | null; fmt: (v: number) => string; better: "up" | "down" }) {
  const max = Math.max(before ?? 0, now ?? 0, 0.0001);
  const good = before != null && now != null && (better === "up" ? now >= before : now <= before);
  const row = (label: string, v: number | null, color: string) => (
    <div className="flex items-center gap-4" title={v == null ? "No data yet" : fmt(v)}>
      <span className="w-28 text-[14.5px] text-ink-mute shrink-0">{label}</span>
      <span className="flex-1 h-9 rounded-lg bg-sand-100 overflow-hidden"><i className="block h-full rounded-lg transition-all duration-700" style={{ width: v == null ? "0%" : `${Math.max(4, (v / max) * 100)}%`, background: color }} /></span>
      <span className="w-16 text-right font-serif font-bold text-[20px]">{v == null ? "–" : fmt(v)}</span>
    </div>);
  return (
    <div className="card">
      <div className="flex items-start justify-between gap-3"><div><h3 className="text-[22px]">{title}</h3><p className="text-ink-soft text-[14.5px] mt-0.5">{sub}</p></div>
        {now != null && before != null && <span className={`pill ${good ? "bg-ok-bg text-ok" : "bg-warn-bg text-warn"}`}>{good ? "Better" : "Not better yet"}</span>}</div>
      <div className="space-y-3 mt-5">{row("Before", before, "#B8CBD8")}{row("With checker", now, "rgb(var(--chart-now))")}</div>
      {now == null && <p className="text-[13.5px] text-ink-mute mt-3">Shows once ads have been approved.</p>}
    </div>);
}

const STATES: [string, string][] = [["INSUFFICIENT_DATA", "Collecting data"], ["IMPROVE", "Improve the rules"], ["EXPAND", "Roll out wider"], ["STOP", "Stop"]];

export default function Dashboard() {
  const [d, setD] = useState<any>(null); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const load = () => api("/metrics/dashboard").then(setD).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);
  const head = <PageHeader eyebrow="Impact" title="Is the checker helping?" sub="How ads are doing with the checker compared with before it, based on your team's own past decisions." />;
  if (!d) return <>{head}<Err e={err} /><div className="skeleton h-64" /></>;
  const s = d.decision_rule.state;
  const facts: [string, string][] = [
    [String(d.n_reviews), "ads checked so far"],
    [d.latency_p50_ms ? `${Math.max(1, Math.round(d.latency_p50_ms / 1000))}s` : "–", "typical time to check an ad"],
    [pct(d.escalation_rate), "sent to a person to decide"],
    [d.cost_per_ad_usd != null ? `$${d.cost_per_ad_usd.toFixed(4)}` : "–", "cost to check one ad"],
  ];
  return (
    <>
      {head}<Err e={err} />
      <div className="grid lg:grid-cols-2 gap-5">
        <Compare title="Ads approved first time" sub="Share of ads that pass without changes." before={d.baseline.first_pass_rate} now={d.first_pass_rate} fmt={(v) => pct(v)} better="up" />
        <Compare title="Rounds of changes per ad" sub="How many times an ad goes back and forth." before={d.baseline.avg_revision_rounds} now={d.avg_revision_rounds} fmt={(v) => v.toFixed(1)} better="down" />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 mt-5 bg-navy text-white rounded-2xl overflow-hidden">
        {facts.map(([v, l], i) => <div key={l} className={`px-6 py-6 ${i ? "lg:border-l border-white/15" : ""}`}><div className="font-serif font-bold text-[36px] text-gold-light leading-none">{v}</div><div className="text-white/75 mt-2 text-[15px]">{l}</div></div>)}
      </div>
      <div className="grid lg:grid-cols-[1.3fr_1fr] gap-5 mt-5">
        <div className="card">
          <div className="eyebrow mb-1">Our decision</div>
          <h3 className="text-[24px]">Should we use it more widely?</h3>
          <ol className="flex mt-5 rounded-xl overflow-hidden border border-sand-200">{STATES.map(([k, l]) => <li key={k} className={`flex-1 text-center py-3 text-[14px] font-semibold ${k === s ? "bg-navy text-white" : "bg-sand-100 text-ink-mute"}`}>{l}</li>)}</ol>
          <p className="text-ink-soft mt-4">We roll it out wider once ads are approved first time more often than before and reviewers rarely disagree with it, two weeks in a row. If not, we improve the rules and test again.</p>
        </div>
        <div className="card">
          <div className="flex items-center justify-between gap-3"><div><div className="eyebrow mb-1">This week</div><h3 className="text-[24px]">Weekly summary</h3></div>
            <button className="btn-ghost" disabled={busy} onClick={() => { setBusy(true); api("/reports/weekly", { method: "POST" }).then(load).catch((e) => setErr(e.message)).finally(() => setBusy(false)); }}>{busy ? "Writing…" : "Write summary"}</button></div>
          <p className="text-ink-soft mt-3">{d.weekly_report?.summary ?? "No summary yet. We'll list the rules ads break most and where reviewers disagreed."}</p>
        </div>
      </div>
    </>
  );
}
