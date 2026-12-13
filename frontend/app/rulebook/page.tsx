"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Chip, Empty, Err, PageHeader } from "@/components/Shell";

const kindTone = (k: string) => (k === "hard" ? "bad" : k === "soft" ? "warn" : "info");

export default function Rulebook() {
  const [versions, setVersions] = useState<any[]>([]); const [cur, setCur] = useState<any>(null);
  const [src, setSrc] = useState(""); const [err, setErr] = useState(""); const [diff, setDiff] = useState<any>(null); const [busy, setBusy] = useState("");
  const [edit, setEdit] = useState<Record<string, string>>({});
  const refresh = async (v?: number) => {
    const vs = await api("/rulebooks"); setVersions(vs); setEdit({});
    const t = v ?? vs.find((x: any) => x.status === "ACTIVE")?.version ?? vs[0]?.version;
    if (t) setCur(await api(`/rulebooks/${t}`));
  };
  useEffect(() => { refresh().catch((e) => setErr(e.message)); }, []);
  const run = async (name: string, fn: () => Promise<any>) => { setBusy(name); setErr(""); try { await fn(); } catch (e: any) { setErr(e.message); } setBusy(""); };
  const save = (key: string, field: string, val: string) => run("save", async () => {
    const body: any = {}; body[field] = field === "params" ? JSON.parse(val) : val;
    const d = await api(`/rulebooks/${cur.version}/rules/${key}`, { method: "PATCH", json: body }); setDiff(null); await refresh(d.version);
  });
  return (
    <>
      <PageHeader eyebrow="Rulebook" title="The rules, in _plain sight_" sub="Every change is a draft first. Test it on the golden set, see exactly which ads flip, then publish. Rollback is one click." />
      <div className="grid lg:grid-cols-[240px_1fr] gap-8 items-start">
        <aside className="space-y-2 lg:sticky lg:top-8">
          <div className="label">Versions</div>
          {versions.map((v) => (
            <button key={v.version} onClick={() => { setDiff(null); refresh(v.version); }}
              className={`w-full flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition ${cur?.version === v.version ? "bg-white border-cloud-500 shadow-soft" : "bg-sand-50 border-sand-200 hover:bg-white"}`}>
              <span className="font-extrabold text-[16px]">v{v.version}</span><Chip v={v.status}>{v.status.toLowerCase()}</Chip>
            </button>))}
          <details className="card-flat mt-4"><summary className="cursor-pointer text-[13px] font-medium">Compile from rules text</summary>
            <textarea className="input mt-3" rows={7} placeholder={"H1. No medical claims…\nS1. Tone is warm and calm…"} value={src} onChange={(e) => setSrc(e.target.value)} />
            <button className="btn mt-3 w-full" disabled={!src || busy === "compile"} onClick={() => run("compile", async () => { const d = await api("/rulebooks/compile", { json: { source_text: src, claims: [] } }); await refresh(d.version); })}>{busy === "compile" ? "Compiling…" : "Compile draft"}</button>
          </details>
        </aside>
        <section className="space-y-4 min-w-0">
          <Err e={err} />
          {!cur ? <div className="skeleton h-40" /> : <>
            <div className="card flex items-center gap-3 flex-wrap !py-4">
              <h2 className="text-[22px]">Version {cur.version}</h2><Chip v={cur.status}>{cur.status.toLowerCase()}</Chip>
              <div className="ml-auto flex gap-2">
                {cur.status === "DRAFT" && <>
                  <button className="btn-ghost" disabled={!!busy} onClick={() => run("test", async () => setDiff(await api(`/rulebooks/${cur.version}/test`, { method: "POST" })))}>{busy === "test" ? "Testing on golden set…" : "Test this change"}</button>
                  <button className="btn-accent" disabled={!!busy} onClick={() => run("pub", async () => { await api(`/rulebooks/${cur.version}/publish`, { method: "POST", idem: true }); setDiff(null); await refresh(cur.version); })}>Publish</button></>}
                {cur.status === "ARCHIVED" && <button className="btn-ghost" onClick={() => run("rb", async () => { await api(`/rulebooks/${cur.version}/rollback`, { method: "POST", idem: true }); await refresh(cur.version); })}>Roll back to this version</button>}
              </div>
              {cur.status !== "DRAFT" && <p className="basis-full text-[12.5px] text-ink-mute">Editing a rule creates a new draft copy. Nothing live changes until you test and publish.</p>}
            </div>
            {diff && <div className="card space-y-3">
              <div className="flex items-baseline gap-4 flex-wrap"><h3 className="text-[18px]">Verdict diff vs active</h3>
                <span className="text-[13px] text-ink-soft">Agreement {(diff.metrics.verdict_agreement * 100).toFixed(0)}% <span className="text-ink-mute">(active {(diff.active_metrics.verdict_agreement * 100).toFixed(0)}%)</span> · hard false passes {diff.metrics.hard_false_passes}</span></div>
              {diff.flips.length === 0 ? <p className="text-ink-mute">No ad changes verdict.</p> :
                <table className="w-full"><thead><tr><th className="th">Ad</th><th className="th">Verdict</th><th className="th">Rule responsible</th></tr></thead><tbody>
                  {diff.flips.map((f: any) => <tr key={f.ad_id} className="border-t border-sand-200"><td className="py-2 font-mono text-[12px]">{f.ad_id}</td><td><span className="inline-flex items-center gap-1.5"><Chip v={f.from} /> → <Chip v={f.to} /></span></td><td className="text-ink-soft">{f.rules.map((r: any) => `${r.rule_id}: ${r.from} → ${r.to}`).join(", ")}</td></tr>)}</tbody></table>}
            </div>}
            {cur.rules.map((r: any) => {
              const k = r.rubric ? "rubric" : "params"; const ek = r.id + k; const dirty = edit[ek] !== undefined;
              return (
                <article key={r.id} className="card space-y-3">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-[12px] text-ink-mute w-7">{r.id}</span><h3 className="text-[17px]">{r.title}</h3>
                    <Chip tone={kindTone(r.kind)}>{r.kind}</Chip><span className="tag">{r.check}</span>{r.severity === "warn" && <span className="tag">warn only</span>}
                  </div>
                  {r.source_sentence && <p className="text-[12.5px] text-ink-mute italic">“{r.source_sentence}”</p>}
                  <textarea className={`input ${r.rubric ? "" : "font-mono text-[12px]"}`} rows={r.rubric ? 2 : 3} defaultValue={r.rubric ?? JSON.stringify(r.params)} onChange={(e) => setEdit({ ...edit, [ek]: e.target.value })} />
                  {dirty && <button className="btn-accent" onClick={() => save(r.id, k, edit[ek])}>Save as draft</button>}
                  <div className="grid sm:grid-cols-2 gap-2 text-[12.5px]">
                    {r.examples.map((e: any, i: number) => <div key={i} className={`rounded-xl px-3 py-2 ${e.label === "pass" ? "bg-ok-bg/70" : "bg-bad-bg/70"}`}><span className={`font-semibold uppercase text-[10.5px] tracking-wider ${e.label === "pass" ? "text-ok" : "text-bad"}`}>{e.label}</span><br />{e.text}</div>)}
                    {r.examples.length === 0 && <span className="text-warn">No examples yet. Add a passing and a failing one to publish.</span>}
                  </div>
                </article>);
            })}
          </>}
        </section>
      </div>
    </>
  );
}
