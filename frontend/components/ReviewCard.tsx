"use client";
import { useState } from "react";
import { Chip, Highlight } from "./Shell";
import { useRuleNames } from "@/lib/rules";


export default function ReviewCard({ r, children }: { r: any; children?: React.ReactNode }) {
  const last = r.results.filter((x: any) => x.attempt === r.attempts);
  const name = useRuleNames();
  const [showOrig, setShowOrig] = useState(false);
  const [showPassed, setShowPassed] = useState(false);
  const hasRewrite = r.rewrites.length > 0;
  const ad = hasRewrite && showOrig ? r.rewrites[0].before : (r.detail?.final_ad ?? r.ad);
  const trace: string[] = r.detail?.trace ?? [];
  const ev = last.map((x: any) => x.evidence);
  const api = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
  const failed = last.filter((x: any) => x.verdict !== "pass");
  const incomplete = (r.detail?.errors?.length ?? 0) > 0 || last.length === 0;
  const state = failed.some((x: any) => x.verdict === "fail") ? "fix" : incomplete || r.status === "NEEDS_HUMAN" || failed.length ? "person" : "ok";
  return (
    <div className="card !p-0 overflow-hidden">
      <div className="px-7 pt-6 pb-5 border-b border-sand-200 flex items-start gap-4 flex-wrap">
        <span className={`w-12 h-12 rounded-full grid place-items-center text-white text-[22px] font-bold shrink-0 ${state === "ok" ? "bg-ok" : state === "fix" ? "bg-bad" : "bg-warn"}`}>{state === "ok" ? "✓" : state === "fix" ? "!" : "?"}</span>
        <div className="flex-1 min-w-0">
          <h3 className="text-[24px] leading-tight">{state === "ok" ? (r.attempts > 0 ? "Fixed and ready to approve" : "Ready to approve") : state === "fix" ? `${failed.length} thing${failed.length > 1 ? "s" : ""} to fix` : "A person needs to look at this"}</h3>
          <p className="text-ink-mute text-[14.5px] mt-0.5">{incomplete ? (last.length ? `Only ${last.length} of the rules could be checked` : "The checks could not run") : failed.length === 0 ? `Passed all ${last.length} rules` : `${last.length - failed.length} of ${last.length} rules passed`}{r.attempts > 0 && ` · we suggested ${r.attempts} rewrite${r.attempts > 1 ? "s" : ""}`} · checked in {(r.latency_ms / 1000).toFixed(1)}s</p>
        </div>
        <div className="flex gap-2 flex-wrap">{trace.includes("escalate_to_human") && <Chip tone="warn">Needs a person&apos;s judgement</Chip>}<Chip v={r.status}>{r.status === "AWAITING_APPROVAL" ? "Waiting for approval" : r.status.replace("_", " ").toLowerCase()}</Chip></div>
      </div>
      {(r.detail?.errors?.length ?? 0) > 0 && <div className="px-6 py-3 bg-bad-bg text-bad text-[13px]">{/quota|429|RESOURCE_EXHAUSTED/i.test(r.detail.errors.join(" ")) ? "The checker hit its daily usage limit before finishing, so this ad went to a person instead of passing." : "Some checks could not finish, so this ad went to a person instead of passing."}</div>}
      <div className="grid md:grid-cols-[1fr_1.1fr]">
        <div className="p-6 md:border-r border-sand-200 bg-sand-50">
          <div className="flex items-center justify-between mb-1.5"><div className="label !mb-0">{hasRewrite ? (showOrig ? "Your original" : "Ad with suggested fix") : "Your ad"}</div>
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
          {failed.length > 0 && <><div className="label">What to fix</div>
          <ul className="space-y-3 mb-5">{failed.map((x: any, i: number) => (
            <li key={i} className="rounded-xl border border-bad/20 bg-bad-bg/50 p-3.5">
              <div className="flex items-center gap-2 flex-wrap"><span className="font-semibold text-[15.5px]">{name(x.rule_key)}</span><Chip v={x.verdict}>{x.verdict === "unsure" ? "Not sure" : "Breaks the rule"}</Chip></div>
              <p className="text-[14.5px] mt-1.5 text-ink-soft">{x.evidence && (x.rule_key.startsWith("V") ? <span className="italic mr-1">{x.evidence}.</span> : <mark className="bg-[#F6DFA4] rounded px-1 mr-1">{x.evidence}</mark>)}{x.reason}</p>
            </li>))}</ul></>}
          {last.length - failed.length > 0 && <button onClick={() => setShowPassed(!showPassed)} className="w-full flex items-center justify-between rounded-xl bg-ok-bg/60 border border-ok/15 px-4 py-3 text-left">
            <span className="font-semibold text-ok text-[15px]">✓ {last.length - failed.length} rules passed</span><span className="text-[13.5px] text-ok/80">{showPassed ? "Hide" : "Show"}</span></button>}
          {showPassed && <ul className="mt-2 divide-y divide-sand-200">{last.filter((x: any) => x.verdict === "pass").map((x: any, i: number) => <li key={i} className="py-2 text-[14.5px] flex justify-between"><span>{name(x.rule_key)}</span><span className="text-ok">✓</span></li>)}</ul>}
        </div>
      </div>
      {r.rewrites.length > 0 && (
        <div className="px-6 pb-6">
          <div className="label">What we changed</div>
          <div className="space-y-3">{r.rewrites.map((w: any) => (
            <div key={w.attempt} className="grid md:grid-cols-2 gap-3 text-[13px]">
              <div className="rounded-xl bg-bad-bg/60 border border-bad/10 p-3"><div className="text-[11px] font-semibold uppercase tracking-wider text-bad mb-1">Your version</div><b>{w.before.headline}</b><br />{w.before.primary_text}<br /><span className="text-ink-mute">{w.before.cta}</span></div>
              <div className="rounded-xl bg-ok-bg/70 border border-ok/10 p-3"><div className="text-[11px] font-semibold uppercase tracking-wider text-ok mb-1">Suggested fix {r.rewrites.length > 1 ? w.attempt : ""}</div><b>{w.after.headline}</b><br />{w.after.primary_text}<br /><span className="text-ink-mute">{w.after.cta}</span><div className="text-[12px] text-ink-mute mt-2 italic">{w.change_note}</div></div>
            </div>))}</div>
        </div>)}
      {children && <div className="px-7 py-4 border-t border-sand-200 bg-sand-100/60">{children}</div>}
    </div>
  );
}
