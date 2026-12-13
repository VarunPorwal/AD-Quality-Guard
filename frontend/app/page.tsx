"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Chip, Err, PageHeader, Stat } from "@/components/Shell";
import PipelineGraph from "@/components/PipelineGraph";

const pct = (x: number | null | undefined) => (x == null ? "–" : `${(x * 100).toFixed(0)}%`);

export default function Overview() {
  const [d, setD] = useState<any>(null);
  const [evals, setEvals] = useState<any[]>([]);
  const [recent, setRecent] = useState<any[]>([]);
  const [rules, setRules] = useState<any[]>([]);
  const [q, setQ] = useState<any[]>([]);
  const [err, setErr] = useState("");

  useEffect(() => {
    Promise.all([api("/metrics/dashboard"), api("/evals"), api("/reviews"), api("/metrics/rules").catch(() => []), api("/queue")])
      .then(([a, b, c, r, qu]) => { setD(a); setEvals(b); setRecent(c.slice(0, 7)); setRules(r.slice(0, 6)); setQ(qu); })
      .catch((e) => setErr(e.message));
  }, []);

  const ev = evals[0]?.metrics;
  const max = Math.max(1, ...rules.map((r) => r.fails));
  return (
    <>
      <PageHeader eyebrow="Overview" title="Ad quality at a glance"
        sub="Hard rules are enforced in code, a model judges tone and visuals, and a person approves. Everything below is measured, not assumed."
        action={<Link href="/review" className="btn-accent">Review an ad</Link>} />
      <Err e={err} />
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        <Stat label="Hard-rule false passes" value={ev ? ev.hard_false_passes : "–"} hint="Latest eval · must be 0" tone={ev ? (ev.hard_false_passes ? "bad" : "good") : undefined} />
        <Stat label="Judge agreement" value={pct(ev?.verdict_agreement)} hint="vs human labels" />
        <Stat label="First-pass rate" value={pct(d?.first_pass_rate)} hint={d ? `Baseline ${pct(d.baseline.first_pass_rate)}` : ""} />
        <Stat label="Reviews" value={d?.n_reviews ?? "–"} hint="Completed runs" />
        <Stat label="Waiting on a person" value={q.length} hint="Approval queue" />
        <Stat label="Cost per ad" value={d?.cost_per_ad_usd != null ? `$${d.cost_per_ad_usd.toFixed(4)}` : "–"} hint="Token usage × price" />
      </div>
      <div className="grid xl:grid-cols-[1.5fr_1fr] gap-4 mt-4">
        <section className="card !p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-[16px]">Review pipeline</h3>
            <Link href="/workflow" className="text-[12.5px] font-semibold text-cloud-700 underline underline-offset-2">Explore</Link>
          </div>
          <PipelineGraph height={300} steps={[]} />
        </section>
        <section className="card !p-4">
          <h3 className="text-[16px] mb-3">Most-failed rules</h3>
          {rules.length === 0 ? <p className="text-ink-mute">No failures recorded yet.</p> : (
            <ul className="space-y-2.5">
              {rules.map((r) => (
                <li key={r.rule} className="flex items-center gap-3">
                  <span className="font-mono text-[12px] w-7">{r.rule}</span>
                  <span className="flex-1 h-2.5 rounded bg-sand-200 overflow-hidden"><i className="block h-full bg-ink-nav" style={{ width: `${(r.fails / max) * 100}%` }} /></span>
                  <span className="tabular-nums text-[12.5px] w-6 text-right">{r.fails}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <div className="grid xl:grid-cols-[1.5fr_1fr] gap-4 mt-4">
        <section className="card !p-0 overflow-hidden">
          <div className="px-4 py-3 border-b border-sand-300 flex justify-between">
            <h3 className="text-[16px]">Recent reviews</h3>
            <Link href="/queue" className="text-[12.5px] font-semibold text-cloud-700 underline underline-offset-2">Open queue</Link>
          </div>
          <table className="w-full">
            <tbody>
              {recent.length === 0 ? <tr><td className="p-4 text-ink-mute">No reviews yet.</td></tr> : recent.map((r) => (
                <tr key={r.id} className="border-t border-sand-200 first:border-0">
                  <td className="px-4 py-2.5 font-semibold">{r.headline}</td>
                  <td><Chip v={r.verdict}>{r.verdict ?? "—"}</Chip></td>
                  <td><Chip v={r.status}>{r.status.replace("_", " ").toLowerCase()}</Chip></td>
                  <td className="pr-4 text-right text-[12px] text-ink-mute font-mono">{r.id}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section className="card !p-4">
          <h3 className="text-[16px] mb-2">Decision rule</h3>
          <div className="text-[22px] font-extrabold mb-1">{d?.decision_rule.state === "INSUFFICIENT_DATA" ? "Collecting data" : d?.decision_rule.state ?? "–"}</div>
          <p className="text-ink-soft text-[13px]">{d?.decision_rule.text}</p>
        </section>
      </div>
    </>
  );
}
