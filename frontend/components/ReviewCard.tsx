"use client";
import { Chip, Highlight } from "./Shell";

const STEPS = ["load_context", "deterministic_checks", "text_judge_fast", "text_judge_strong", "vision_judge", "aggregate", "rewrite"];

export default function ReviewCard({ r }: { r: any }) {
  const last = r.results.filter((x: any) => x.attempt === r.attempts);
  const ad = r.detail?.final_ad ?? r.ad;
  return (
    <div className="card space-y-4">
      <div className="flex items-center gap-2 flex-wrap">
        <Chip v={r.verdict}>{r.verdict ?? "no verdict"}</Chip><Chip v={r.status === "NEEDS_HUMAN" ? "unsure" : r.status}>{r.status}</Chip>
        <span className="text-xs text-slate-500">rulebook v{r.rulebook_version} · prompts {r.prompt_version} · ${r.cost_usd.toFixed(4)} · {r.latency_ms} ms · trace {r.trace_id}</span>
      </div>
      <div className="flex flex-wrap gap-1 text-xs text-slate-500">
        {(r.detail?.trace ?? []).map((s: string, i: number) => <span key={i} className={`chip ${s.endsWith("ERROR") ? "border-red-300 text-red-600" : "border-slate-200"}`}>{s}</span>)}
      </div>
      {(r.detail?.errors?.length ?? 0) > 0 && <p className="text-sm text-red-600">Failed closed: {r.detail.errors.join("; ")}</p>}
      <div className="text-sm space-y-1 border rounded-md p-3 bg-slate-50">
        <div className="font-semibold"><Highlight text={ad.headline} evidence={last.map((x: any) => x.evidence)} /></div>
        <div><Highlight text={ad.primary_text} evidence={last.map((x: any) => x.evidence)} /></div>
        <div className="text-slate-500"><Highlight text={ad.cta} evidence={last.map((x: any) => x.evidence)} /></div>
        {r.has_image && <img src={`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"}/reviews/${r.id}/image`} alt="creative" className="w-64 rounded border mt-2" />}
      </div>
      <table className="w-full text-sm">
        <thead><tr className="text-left text-xs text-slate-500"><th>Rule</th><th>Result</th><th>Source</th><th>Evidence / reason</th></tr></thead>
        <tbody>{last.map((x: any, i: number) => (
          <tr key={i} className="border-t"><td className="py-1 font-mono">{x.rule_key}</td><td><Chip v={x.verdict} /></td>
            <td><span className="chip border-slate-200">{x.source}{x.source !== "code" && ` · ${(x.confidence * 100).toFixed(0)}%`}</span></td>
            <td className="text-slate-600">{x.evidence && <mark className="bg-yellow-100 px-0.5">{x.evidence}</mark>} {x.verdict !== "pass" && x.reason}</td></tr>))}</tbody>
      </table>
      {r.rewrites.length > 0 && <div><h4 className="text-sm font-semibold mb-1">Rewrite timeline</h4>
        {r.rewrites.map((w: any) => (
          <div key={w.attempt} className="grid md:grid-cols-2 gap-2 text-xs mb-2">
            <div className="border rounded p-2 bg-red-50"><b>Before</b><br />{w.before.headline}<br />{w.before.primary_text}<br />{w.before.cta}</div>
            <div className="border rounded p-2 bg-green-50"><b>After (attempt {w.attempt})</b><br />{w.after.headline}<br />{w.after.primary_text}<br />{w.after.cta}<div className="text-slate-500 mt-1">{w.change_note}</div></div>
          </div>))}</div>}
    </div>
  );
}
