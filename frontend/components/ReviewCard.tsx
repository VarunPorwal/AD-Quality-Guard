"use client";
import { useState } from "react";
import { Chip, Highlight } from "./Shell";

const STEPS: [string, string][] = [["deterministic_checks", "Code checks"], ["text_judge_fast", "Tone judge"], ["vision_judge", "Vision"], ["aggregate", "Verdict"], ["rewrite", "Rewrite"]];
const SRC: Record<string, string> = { code: "Code", fast: "Fast model", strong: "Strong model" };

export default function ReviewCard({ r }: { r: any }) {
  const last = r.results.filter((x: any) => x.attempt === r.attempts);
  const [showOrig, setShowOrig] = useState(false);
  const hasRewrite = r.rewrites.length > 0;
  const ad = hasRewrite && showOrig ? r.rewrites[0].before : (r.detail?.final_ad ?? r.ad);
  const trace: string[] = r.detail?.trace ?? [];
  const ev = last.map((x: any) => x.evidence);
  const api = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
  const failed = last.filter((x: any) => x.verdict !== "pass");
  return (
    <div className="card !p-0 overflow-hidden">
      <div className="px-6 pt-6 pb-5 border-b border-sand-200">
        <div className="flex items-center gap-2 flex-wrap">
          <Chip v={r.verdict}>{r.verdict ?? "No verdict"}</Chip><Chip v={r.status}>{r.status.replace("_", " ").toLowerCase()}</Chip>
          {r.attempts > 0 && <Chip tone="info">{r.attempts} rewrite{r.attempts > 1 ? "s" : ""}</Chip>}
        </div>
        <h3 className="text-[22px] mt-3">{failed.length === 0 ? "Passed every rule" : `${failed.length} rule${failed.length > 1 ? "s" : ""} need attention`}</h3>
        <div className="flex flex-wrap gap-x-5 gap-y-1 text-[12px] text-ink-mute mt-1">
          <span>Rulebook v{r.rulebook_version}</span><span>${r.cost_usd.toFixed(4)}</span><span>{r.latency_ms} ms</span><span>Trace {r.trace_id}</span>
        </div>
        <ol className="flex flex-wrap gap-1.5 mt-4">
          {STEPS.map(([k, l]) => { const ran = trace.includes(k); const err = trace.includes(k + ":ERROR");
            return <li key={k} className={`text-[11.5px] px-2.5 py-1 rounded-full border ${err ? "border-bad/40 text-bad bg-bad-bg" : ran ? "border-mist-300 bg-mist-100 text-mist-700" : "border-sand-200 text-ink-mute/70"}`}>{l}</li>; })}
          {trace.includes("escalate_to_human") && <li className="text-[11.5px] px-2.5 py-1 rounded-full bg-warn-bg text-warn">Escalated to a person</li>}
        </ol>
      </div>
      {(r.detail?.errors?.length ?? 0) > 0 && <div className="px-6 py-3 bg-bad-bg text-bad text-[13px]">Failed closed, routed to a person: {r.detail.errors.join("; ")}</div>}
      <div className="grid md:grid-cols-[1fr_1.1fr]">
        <div className="p-6 md:border-r border-sand-200 bg-sand-50">
          <div className="flex items-center justify-between mb-1.5"><div className="label !mb-0">{hasRewrite ? (showOrig ? "Submitted copy" : "Final copy after rewrite") : "Ad as reviewed"}</div>
            {hasRewrite && <button onClick={() => setShowOrig(!showOrig)} className="text-[12px] font-semibold text-cloud-700 underline underline-offset-2">{showOrig ? "Show final" : "Show original"}</button>}</div>
          <div className="bg-white rounded-2xl border border-sand-200 shadow-soft overflow-hidden">
            {r.has_image && <img src={`${api}/reviews/${r.id}/image`} alt="Ad creative" className="w-full border-b border-sand-200" />}
            <div className="p-4 space-y-1.5">
              <div className="font-extrabold text-[18px] leading-snug"><Highlight text={ad.headline} evidence={ev} /></div>
              <p className="text-ink-soft"><Highlight text={ad.primary_text} evidence={ev} /></p>
              <div className="pt-2"><span className="inline-block rounded-full bg-ink text-white text-[12px] px-3 py-1"><Highlight text={ad.cta} evidence={ev} /></span></div>
            </div>
          </div>
        </div>
        <div className="p-6">
          <div className="label">Rule results</div>
          <ul className="divide-y divide-sand-200">
            {[...last].sort((a: any, b: any) => (a.verdict === "pass" ? 1 : 0) - (b.verdict === "pass" ? 1 : 0)).map((x: any, i: number) => (
              <li key={i} className="py-2.5 flex gap-3">
                <span className="font-mono text-[12px] w-7 pt-0.5 text-ink-mute">{x.rule_key}</span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap"><Chip v={x.verdict} />
                    <span className="text-[11.5px] text-ink-mute">{SRC[x.source]}{x.source !== "code" && ` · ${(x.confidence * 100).toFixed(0)}% sure`}</span></div>
                  {x.verdict !== "pass" && <p className="text-[13px] mt-1 text-ink-soft">{x.evidence && (x.rule_key.startsWith("V") ? <span className="italic mr-1">{x.evidence}.</span> : <mark className="bg-[#FFE9A8] rounded px-1 mr-1">{x.evidence}</mark>)}{x.reason}</p>}
                </div>
              </li>))}
          </ul>
        </div>
      </div>
      {r.rewrites.length > 0 && (
        <div className="px-6 pb-6">
          <div className="label">Rewrite timeline</div>
          <div className="space-y-3">{r.rewrites.map((w: any) => (
            <div key={w.attempt} className="grid md:grid-cols-2 gap-3 text-[13px]">
              <div className="rounded-xl bg-bad-bg/60 border border-bad/10 p-3"><div className="text-[11px] font-semibold uppercase tracking-wider text-bad mb-1">Before</div><b>{w.before.headline}</b><br />{w.before.primary_text}<br /><span className="text-ink-mute">{w.before.cta}</span></div>
              <div className="rounded-xl bg-ok-bg/70 border border-ok/10 p-3"><div className="text-[11px] font-semibold uppercase tracking-wider text-ok mb-1">After · attempt {w.attempt}</div><b>{w.after.headline}</b><br />{w.after.primary_text}<br /><span className="text-ink-mute">{w.after.cta}</span><div className="text-[12px] text-ink-mute mt-2 italic">{w.change_note}</div></div>
            </div>))}</div>
        </div>)}
    </div>
  );
}
