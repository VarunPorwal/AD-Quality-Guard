"use client";
import { useEffect, useState } from "react";
import { api, getRole } from "@/lib/api";
import { Check, X } from "lucide-react";
import { Chip, Empty, Err, PageHeader } from "@/components/Shell";

const kindTone = (k: string) => (k === "hard" ? "bad" : k === "soft" ? "warn" : "info");

export default function Rulebook() {
  const [versions, setVersions] = useState<any[]>([]); const [cur, setCur] = useState<any>(null);
  const [src, setSrc] = useState(""); const [err, setErr] = useState(""); const [diff, setDiff] = useState<any>(null); const [busy, setBusy] = useState("");
  const [edit, setEdit] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState(false); const [lead, setLead] = useState(false);
  useEffect(() => setLead(getRole() === "creative_lead"), []);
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
      <PageHeader eyebrow="Our rules" title="What every ad must follow" sub="Plain words, with an example of what works and what doesn't. Check these before you write and your ads will pass first time."
        action={lead ? <button className={editing ? "btn" : "btn-ghost !bg-sand-50/70"} onClick={() => setEditing(!editing)}>{editing ? "Done editing" : "Edit rules"}</button> : undefined} />
      {!editing ? <PlainRules cur={cur} /> :
      <div className="grid lg:grid-cols-[240px_1fr] gap-8 items-start">
        <aside className="space-y-2 lg:sticky lg:top-8">
          <div className="label">Versions</div>
          {versions.map((v) => (
            <button key={v.version} onClick={() => { setDiff(null); refresh(v.version); }}
              className={`w-full flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition ${cur?.version === v.version ? "bg-sand-50 border-cloud-500 shadow-soft" : "bg-sand-50 border-sand-200 hover:bg-sand-50"}`}>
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
                  {diff.flips.map((f: any) => <tr key={f.ad_id} className="border-t border-sand-200"><td className="py-2  text-[12px]">{f.ad_id}</td><td><span className="inline-flex items-center gap-1.5"><Chip v={f.from} /> → <Chip v={f.to} /></span></td><td className="text-ink-soft">{f.rules.map((r: any) => `${r.rule_id}: ${r.from} → ${r.to}`).join(", ")}</td></tr>)}</tbody></table>}
            </div>}
            {cur.rules.map((r: any) => {
              const k = r.rubric ? "rubric" : "params"; const ek = r.id + k; const dirty = edit[ek] !== undefined;
              return (
                <article key={r.id} className="card space-y-3">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-[17px]">{r.title}</h3>
                    <Chip tone={kindTone(r.kind)}>{r.kind}</Chip><span className="tag">{r.check}</span>{r.severity === "warn" && <span className="tag">warn only</span>}
                  </div>
                  {r.source_sentence && <p className="text-[12.5px] text-ink-mute italic">“{r.source_sentence}”</p>}
                  <textarea className={`input ${r.rubric ? "" : " text-[12px]"}`} rows={r.rubric ? 2 : 3} defaultValue={r.rubric ?? JSON.stringify(r.params)} onChange={(e) => setEdit({ ...edit, [ek]: e.target.value })} />
                  {dirty && <button className="btn-accent" onClick={() => save(r.id, k, edit[ek])}>Save as draft</button>}
                  <div className="grid sm:grid-cols-2 gap-2 text-[12.5px]">
                    {r.examples.map((e: any, i: number) => <div key={i} className={`rounded-xl px-3 py-2 ${e.label === "pass" ? "bg-ok-bg/70" : "bg-bad-bg/70"}`}><span className={`font-semibold uppercase text-[10.5px] tracking-wider ${e.label === "pass" ? "text-ok" : "text-bad"}`}>{e.label}</span><br />{e.text}</div>)}
                    {r.examples.length === 0 && <span className="text-warn">No examples yet. Add a passing and a failing one to publish.</span>}
                  </div>
                </article>);
            })}
          </>}
        </section>
      </div>}
    </>
  );
}

const GROUPS: [string, string, string][] = [
  ["hard", "Always enforced", "These are checked automatically, word for word. An ad that breaks one cannot be approved."],
  ["soft", "Judgement calls", "These are about tone and clarity. We flag them with the reason; a person makes the final call."],
  ["visual", "Image checks", "These apply when you add an image to your ad."],
];

function PlainRules({ cur }: { cur: any }) {
  if (!cur) return <div className="skeleton h-64" />;
  return (
    <div className="space-y-14">
      {GROUPS.map(([kind, title, sub]) => {
        const rules = cur.rules.filter((r: any) => r.kind === kind);
        if (!rules.length) return null;
        return (
          <section key={kind}>
            <div className="text-center max-w-2xl mx-auto mb-7"><h2 className="text-[32px]">{title}</h2><p className="text-ink-soft text-[17px] mt-1.5">{sub}</p></div>
            <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">
              {rules.map((r: any) => {
                const good = r.examples.find((e: any) => e.label === "pass"); const bad = r.examples.find((e: any) => e.label !== "pass");
                const words: string[] = (r.params?.terms ?? r.params?.names ?? []).slice(0, 8);
                return (
                  <article key={r.id} className="bg-sand-50 rounded-2xl shadow-soft border border-sand-200/80 overflow-hidden flex flex-col">
                    <div className="band-label">{kind === "hard" ? "Always enforced" : kind === "soft" ? "Judgement call" : "Image check"}</div>
                    <div className="p-6 flex-1 flex flex-col gap-4">
                      <h3 className="text-[21px] leading-snug">{r.title}</h3>
                      {r.rubric && <p className="text-ink-soft text-[15px] -mt-2">{r.rubric.replace(/^PASS if /, "Make sure ").split(". FAIL")[0].replace(/\.$/, "")}.</p>}
                      {!r.rubric && plain(r) && <p className="text-ink-soft text-[15px] -mt-2">{plain(r)}</p>}
                      {words.length > 0 && <div><div className="text-[13px] font-semibold text-ink-mute mb-1.5">Words to avoid</div><div className="flex flex-wrap gap-1.5">{words.map((w) => <span key={w} className="tag">{w}</span>)}</div></div>}
                      <div className="mt-auto space-y-2 text-[14.5px]">
                        {good && <div className="flex gap-2.5 rounded-xl bg-ok-bg/70 px-3.5 py-2.5"><Check size={18} className="text-ok shrink-0 mt-0.5" /><span>{tidy(good.text)}</span></div>}
                        {bad && <div className="flex gap-2.5 rounded-xl bg-bad-bg/70 px-3.5 py-2.5"><X size={18} className="text-bad shrink-0 mt-0.5" /><span>{tidy(bad.text)}</span></div>}
                      </div>
                    </div>
                  </article>);
              })}
            </div>
          </section>);
      })}
    </div>
  );
}

/** Strip test-only notes like "(has_promo=true)" from examples. */
const tidy = (t: string) => t.replace(/\s*\([a-z_]+=[a-z]+\)/gi, "");

/** One plain sentence for code-checked rules, built from their settings. */
function plain(r: any): string {
  const p = r.params ?? {};
  switch (r.check) {
    case "max_length": { const f = p.fields ?? {}; return `Headline up to ${f.headline} characters, main text up to ${f.primary_text}, button text up to ${f.cta}.`; }
    case "claims_allowlist": return "Only use promises from the approved list: our trial, warranty, shipping, certifications and ratings, with the exact numbers.";
    case "required_text_if": return p.required_text ? `If the ad mentions a discount, it must also say "${p.required_text[0].toUpperCase() + p.required_text.slice(1)}".` : "Words like \"last chance\" or \"today only\" are only allowed while a promotion is running.";
    case "regex_forbid": return p.max_value ? `Discounts can't be more than ${p.max_value}% off.` : "";
    case "banned_terms": return r.id === "H1" ? "Don't say the mattress treats or cures anything." : "Don't claim to be the best or number one.";
    case "competitor_mention": return "Never name another mattress brand.";
    default: return "";
  }
}
