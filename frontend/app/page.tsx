"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { api } from "@/lib/api";
import { Chip, Err, Kpi, PageHeader } from "@/components/Shell";
import PipelineGraph from "@/components/PipelineGraph";

const pct = (x: number | null | undefined) => (x == null ? "–" : `${(x * 100).toFixed(0)}%`);
const KIND_LABEL: Record<string, string> = { hard: "Hard · code", soft: "Soft · model", visual: "Visual · vision" };

function heat(a: number | null) {
  if (a == null) return { bg: "bg-sand-100", bar: "#CFCBC2", txt: "text-ink-mute" };
  if (a >= 0.95) return { bg: "bg-[#EAF6F0]", bar: "#17704F", txt: "text-ok" };
  if (a >= 0.85) return { bg: "bg-[#FBF3DF]", bar: "#0E8F6E", txt: "text-warn" };
  return { bg: "bg-[#FBE9E7]", bar: "#A82E27", txt: "text-bad" };
}

export default function Overview() {
  const [d, setD] = useState<any>(null);
  const [run, setRun] = useState<any>(null);
  const [recent, setRecent] = useState<any[]>([]);
  const [rules, setRules] = useState<any[]>([]);
  const [q, setQ] = useState<any[]>([]);
  const [err, setErr] = useState("");

  useEffect(() => {
    Promise.all([api("/metrics/dashboard"), api("/evals"), api("/reviews"), api("/metrics/rules").catch(() => []), api("/queue")])
      .then(async ([a, evs, c, r, qu]) => {
        setD(a); setRecent(c.slice(0, 6)); setRules(r.slice(0, 6)); setQ(qu);
        if (evs[0]) setRun(await api(`/evals/${evs[0].id}`));
      }).catch((e) => setErr(e.message));
  }, []);

  const m = run?.metrics;
  const per: [string, any][] = run ? Object.entries(run.per_rule) : [];
  const max = Math.max(1, ...rules.map((r) => r.fails));
  return (
    <>
      <PageHeader eyebrow="Overview" title="Ad quality, *measured*."
        sub="Hard rules are enforced in code. A model judges tone and visuals. A person approves. Every number below is checked against human labels."
        action={<Link href="/review" className="btn-accent !px-5 !py-2.5">Review an ad <ArrowRight size={15} /></Link>}>
        <div className="grid grid-cols-2 lg:grid-cols-4">
          <Kpi index="01" label="Hard-rule false passes" value={m ? m.hard_false_passes : "–"} hint="Latest eval · must stay at 0" tone={m ? (m.hard_false_passes ? "bad" : "good") : undefined} />
          <Kpi index="02" label="Judge agreement" value={pct(m?.verdict_agreement)} hint={m ? `κ ${m.kappa.toFixed(2)} · ${m.n_ads} labelled ads` : "No evaluation yet"} ring={m?.verdict_agreement ?? null} />
          <Kpi index="03" label="First-pass rate" value={pct(d?.first_pass_rate)} hint={d ? `Baseline ${pct(d.baseline.first_pass_rate)} from human labels` : ""} />
          <Kpi index="04" label="Cost per ad" value={m ? `$${m.cost_per_ad_usd.toFixed(4)}` : "–"} hint={m ? `p95 ${(m.latency_p95_ms / 1000).toFixed(1)}s · ${pct(m.escalation_rate_strong)} use the strong model` : ""} />
        </div>
      </PageHeader>
      <Err e={err} />

      <section className="card">
        <div className="flex items-end justify-between mb-4 flex-wrap gap-2">
          <div><h3 className="text-[18px]">Judge accuracy by rule</h3><p className="text-ink-mute text-[13px]">Agreement with human labels, per rule, from the latest evaluation.</p></div>
          <div className="flex items-center gap-4 text-[12px] text-ink-soft">
            {[["#17704F", "95%+"], ["#0E8F6E", "85–94%"], ["#A82E27", "below 85%"]].map(([c, l]) => <span key={l} className="flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-sm" style={{ background: c }} />{l}</span>)}
          </div>
        </div>
        {per.length === 0 ? <p className="text-ink-mute">Run an evaluation to see accuracy per rule.</p> : (
          <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-[repeat(15,minmax(0,1fr))] gap-2">
            {per.map(([id, c]) => {
              const h = heat(c.agreement);
              return (
                <div key={id} className={`rounded-lg px-2.5 py-2.5 ${h.bg}`} title={`${KIND_LABEL[c.kind]} · precision ${pct(c.precision)} · recall ${pct(c.recall)} · ${c.n} ads`}>
                  <div className="flex items-center justify-between"><span className="font-mono font-bold text-[12px]">{id}</span><span className={`text-[10px] font-bold uppercase ${h.txt}`}>{c.kind === "hard" ? "code" : c.kind === "soft" ? "model" : "vision"}</span></div>
                  <div className={`font-extrabold text-[22px] leading-none mt-2 tracking-tight ${h.txt}`}>{c.agreement == null ? "–" : Math.round(c.agreement * 100)}<span className="text-[12px] font-bold">%</span></div>
                  <div className="h-1 rounded bg-black/10 mt-2 overflow-hidden"><i className="block h-full" style={{ width: `${(c.agreement ?? 0) * 100}%`, background: h.bar }} /></div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="mt-4">
        <div className="flex items-center justify-between mb-2"><h3 className="text-[18px]">Review pipeline</h3>
          <Link href="/workflow" className="text-[13px] font-semibold text-cloud-700 inline-flex items-center gap-1">Explore the workflow <ArrowRight size={14} /></Link></div>
        <PipelineGraph height={400} steps={[]} />
      </section>

      <div className="grid xl:grid-cols-[1.6fr_1fr] gap-4 mt-4 items-start">
        <section className="card !p-0 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-sand-200 flex items-center justify-between">
            <h3 className="text-[16px]">Recent reviews</h3>
            <Link href="/queue" className="text-[13px] font-semibold text-cloud-700 inline-flex items-center gap-1">Open queue ({q.length}) <ArrowRight size={14} /></Link>
          </div>
          <table className="w-full">
            <thead><tr className="bg-sand-100"><th className="th pl-5">Headline</th><th className="th">Verdict</th><th className="th">Status</th><th className="th pr-5 text-right">ID</th></tr></thead>
            <tbody>
              {recent.length === 0 ? <tr><td colSpan={4} className="p-6 text-ink-mute text-center">No reviews yet. Submit an ad to see it here.</td></tr> : recent.map((r) => (
                <tr key={r.id} className="border-t border-sand-200 hover:bg-sand-100/70">
                  <td className="pl-5 py-3 font-semibold">{r.headline}</td>
                  <td><Chip v={r.verdict}>{r.verdict ?? "—"}</Chip></td>
                  <td><Chip v={r.status}>{r.status.replace("_", " ").toLowerCase()}</Chip></td>
                  <td className="pr-5 text-right text-[12px] text-ink-mute font-mono">{r.id}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <div className="space-y-4">
          <section className="card">
            <h3 className="text-[16px] mb-3">Most-failed rules</h3>
            {rules.length === 0 ? <p className="text-ink-mute text-[13px]">No failures recorded yet.</p> : (
              <ul className="space-y-2.5">
                {rules.map((r) => (
                  <li key={r.rule} className="flex items-center gap-3">
                    <span className="font-mono text-[12px] font-bold w-7">{r.rule}</span>
                    <span className="flex-1 h-2 rounded-full bg-sand-200 overflow-hidden"><i className="block h-full rounded-full bg-gradient-to-r from-[#0A0B0C] to-[#19B88F]" style={{ width: `${(r.fails / max) * 100}%` }} /></span>
                    <span className="tabular-nums text-[12.5px] font-semibold w-6 text-right">{r.fails}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="card">
            <div className="label">Decision rule</div>
            <div className="text-[22px] font-extrabold mb-1">{d?.decision_rule.state === "INSUFFICIENT_DATA" ? "Collecting data" : d?.decision_rule.state ?? "–"}</div>
            <p className="text-ink-soft text-[13px]">{d?.decision_rule.text}</p>
          </section>
        </div>
      </div>
    </>
  );
}
