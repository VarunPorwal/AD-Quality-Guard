"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Chip, Err } from "@/components/Shell";

export default function Rulebook() {
  const [versions, setVersions] = useState<any[]>([]); const [cur, setCur] = useState<any>(null);
  const [src, setSrc] = useState(""); const [err, setErr] = useState(""); const [diff, setDiff] = useState<any>(null); const [busy, setBusy] = useState("");
  const [edit, setEdit] = useState<Record<string, string>>({});
  const refresh = async (v?: number) => {
    const vs = await api("/rulebooks"); setVersions(vs);
    const t = v ?? vs.find((x: any) => x.status === "ACTIVE")?.version ?? vs[0]?.version;
    if (t) setCur(await api(`/rulebooks/${t}`));
  };
  useEffect(() => { refresh().catch((e) => setErr(e.message)); }, []);
  const run = async (name: string, fn: () => Promise<any>) => { setBusy(name); setErr(""); try { await fn(); } catch (e: any) { setErr(e.message); } setBusy(""); };
  const save = (key: string, field: string, val: string) => run("save", async () => {
    let body: any = {}; body[field] = field === "params" ? JSON.parse(val) : val;
    const d = await api(`/rulebooks/${cur.version}/rules/${key}`, { method: "PATCH", json: body }); setDiff(null); await refresh(d.version);
  });
  return (
    <div className="grid md:grid-cols-[220px_1fr] gap-6">
      <aside className="space-y-2">
        <h2 className="font-semibold text-sm">Versions</h2>
        {versions.map((v) => (
          <button key={v.version} onClick={() => { setDiff(null); refresh(v.version); }} className={`card w-full text-left text-sm ${cur?.version === v.version ? "ring-1 ring-slate-900" : ""}`}>
            v{v.version} <Chip v={v.status === "ACTIVE" ? "pass" : v.status === "DRAFT" ? "unsure" : ""}>{v.status}</Chip>
          </button>))}
        <details className="card text-sm"><summary className="cursor-pointer">Compile from rules text</summary>
          <textarea className="input mt-2" rows={6} placeholder="Paste rules (e.g. H1. No medical claims ...)" value={src} onChange={(e) => setSrc(e.target.value)} />
          <button className="btn mt-2" disabled={!src || busy === "compile"} onClick={() => run("compile", async () => { const d = await api("/rulebooks/compile", { json: { source_text: src, claims: [] } }); await refresh(d.version); })}>Compile draft</button>
        </details>
      </aside>
      <main className="space-y-3">
        <Err e={err} />
        {cur && <>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="font-semibold">Rulebook v{cur.version}</h2><Chip v={cur.status === "ACTIVE" ? "pass" : "unsure"}>{cur.status}</Chip>
            {cur.status === "DRAFT" && <>
              <button className="btn-ghost" disabled={!!busy} onClick={() => run("test", async () => setDiff(await api(`/rulebooks/${cur.version}/test`, { method: "POST" })))}>{busy === "test" ? "Testing on golden set…" : "Test this change"}</button>
              <button className="btn" disabled={!!busy} onClick={() => run("pub", async () => { await api(`/rulebooks/${cur.version}/publish`, { method: "POST", idem: true }); setDiff(null); await refresh(cur.version); })}>Publish</button></>}
            {cur.status === "ARCHIVED" && <button className="btn-ghost" onClick={() => run("rb", async () => { await api(`/rulebooks/${cur.version}/rollback`, { method: "POST", idem: true }); await refresh(cur.version); })}>Roll back to this version</button>}
          </div>
          {cur.status !== "DRAFT" && <p className="text-xs text-slate-500">Editing a rule creates a new draft copy (copy-on-write). Nothing live changes until you test and publish.</p>}
          {diff && <div className="card text-sm space-y-2">
            <b>Verdict diff vs active (v{diff.active_metrics ? "active" : ""})</b> — agreement {(diff.metrics.verdict_agreement * 100).toFixed(0)}% (active {(diff.active_metrics.verdict_agreement * 100).toFixed(0)}%), hard false passes {diff.metrics.hard_false_passes}
            {diff.flips.length === 0 ? <p className="text-slate-500">No ad changes verdict.</p> :
              <table className="w-full"><thead><tr className="text-xs text-slate-500 text-left"><th>Ad</th><th>Verdict</th><th>Rules responsible</th></tr></thead><tbody>
                {diff.flips.map((f: any) => <tr key={f.ad_id} className="border-t"><td className="font-mono">{f.ad_id}</td><td><Chip v={f.from} /> → <Chip v={f.to} /></td><td>{f.rules.map((r: any) => `${r.rule_id}: ${r.from}→${r.to}`).join(", ")}</td></tr>)}</tbody></table>}
          </div>}
          {cur.rules.map((r: any) => (
            <div key={r.id} className="card text-sm space-y-2">
              <div className="flex gap-2 items-center"><span className="font-mono font-semibold">{r.id}</span><b>{r.title}</b>
                <Chip v={r.kind === "hard" ? "fail" : r.kind === "soft" ? "unsure" : "pass"}>{r.kind}</Chip><span className="chip border-slate-200">{r.check}</span><span className="chip border-slate-200">{r.severity}</span></div>
              {r.source_sentence && <div className="text-xs text-slate-500">Source: “{r.source_sentence}”</div>}
              {r.rubric ? <textarea className="input" rows={2} defaultValue={r.rubric} onChange={(e) => setEdit({ ...edit, [r.id + "r"]: e.target.value })} />
                : <textarea className="input font-mono text-xs" rows={3} defaultValue={JSON.stringify(r.params)} onChange={(e) => setEdit({ ...edit, [r.id + "p"]: e.target.value })} />}
              {(edit[r.id + "r"] !== undefined || edit[r.id + "p"] !== undefined) && <button className="btn" onClick={() => save(r.id, r.rubric ? "rubric" : "params", edit[r.id + (r.rubric ? "r" : "p")])}>Save as draft</button>}
              <div className="text-xs text-slate-500">Examples: {r.examples.map((e: any, i: number) => <span key={i} className="mr-2"><Chip v={e.label}>{e.label}</Chip> {e.text}</span>)}{r.examples.length === 0 && "none"}</div>
            </div>))}
        </>}
      </main>
    </div>
  );
}
