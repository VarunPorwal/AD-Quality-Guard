"use client";
import { useState } from "react";
import { api } from "@/lib/api";
import { Empty, Err, PageHeader } from "@/components/Shell";
import ReviewCard from "@/components/ReviewCard";
import PipelineGraph, { stepsFromReview } from "@/components/PipelineGraph";

export default function Review() {
  const [f, setF] = useState({ headline: "", primary_text: "", cta: "Shop now", has_promo: false });
  const [file, setFile] = useState<File | null>(null);
  const [res, setRes] = useState<any>(null); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true); setErr(""); setRes(null);
    const fd = new FormData();
    Object.entries(f).forEach(([k, v]) => fd.append(k, String(v)));
    if (file) fd.append("image", file);
    try { setRes(await api("/reviews", { form: fd })); } catch (e: any) { setErr(e.message); }
    setBusy(false);
  };
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const n = (s: string, max: number) => <span className={s.length > max ? "text-bad" : "text-ink-mute"}>{s.length}/{max}</span>;
  return (
    <>
      <PageHeader eyebrow="Review" title="Check an ad _before_ it ships" sub="Hard rules are enforced in code. A model judges tone and visuals. A person always approves." />
      <div className="mb-6">
        <div className="flex items-center justify-between mb-2"><div className="label !mb-0">Live pipeline</div>
          <span className="text-[12px] text-ink-mute">{busy ? "Running now" : res ? "Replay of this review's actual trace" : "Waiting for an ad"}</span></div>
        <PipelineGraph height={400} running={busy} steps={res ? stepsFromReview(res) : []} />
      </div>
      <div className="grid xl:grid-cols-[380px_1fr] gap-6 items-start">
        <div className="card space-y-4">
          <div><div className="flex justify-between"><label className="label">Headline</label>{n(f.headline, 40)}</div><input className="input" value={f.headline} onChange={set("headline")} placeholder="Sleep cooler, wake brighter" /></div>
          <div><div className="flex justify-between"><label className="label">Primary text</label>{n(f.primary_text, 125)}</div><textarea className="input" rows={4} value={f.primary_text} onChange={set("primary_text")} placeholder="Breathable foams that keep you comfortable all night." /></div>
          <div><div className="flex justify-between"><label className="label">Call to action</label>{n(f.cta, 20)}</div><input className="input" value={f.cta} onChange={set("cta")} /></div>
          <label className="flex items-start gap-2.5 text-[13px] text-ink-soft cursor-pointer"><input type="checkbox" className="mt-1 accent-[#0E8F6E]" checked={f.has_promo} onChange={(e) => setF({ ...f, has_promo: e.target.checked })} />Active promotion (allows urgency wording)</label>
          <div><label className="label">Image (optional)</label>
            <input type="file" accept="image/png,image/jpeg" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="block w-full text-[13px] text-ink-mute file:mr-3 file:rounded-full file:border-0 file:bg-sand-200 file:px-3.5 file:py-1.5 file:text-[12px] file:font-medium file:text-ink hover:file:bg-sand-300" />
            <p className="text-[11.5px] text-ink-mute mt-1.5">PNG or JPG, up to 5 MB.</p></div>
          <button className="btn-accent w-full !py-2.5" disabled={busy || !f.headline || !f.primary_text} onClick={submit}>{busy ? "Reviewing…" : "Review ad"}</button>
          <Err e={err} />
        </div>
        <div>
          {busy ? <div className="space-y-3"><div className="skeleton h-28" /><div className="skeleton h-64" /></div>
            : res ? <ReviewCard r={res} /> : <Empty title="Nothing reviewed yet" sub="Results appear here with the exact words that broke each rule highlighted in the copy." />}
        </div>
      </div>
    </>
  );
}
