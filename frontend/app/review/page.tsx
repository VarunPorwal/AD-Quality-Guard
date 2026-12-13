"use client";
import { useState } from "react";
import { api } from "@/lib/api";
import { Err } from "@/components/Shell";
import ReviewCard from "@/components/ReviewCard";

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
  return (
    <div className="grid md:grid-cols-[360px_1fr] gap-6">
      <div className="card space-y-3 h-fit">
        <h2 className="font-semibold">Submit an ad</h2>
        <label className="text-xs">Headline<input className="input" value={f.headline} onChange={set("headline")} /></label>
        <label className="text-xs">Primary text<textarea className="input" rows={4} value={f.primary_text} onChange={set("primary_text")} /></label>
        <label className="text-xs">CTA<input className="input" value={f.cta} onChange={set("cta")} /></label>
        <label className="text-xs flex gap-2 items-center"><input type="checkbox" checked={f.has_promo} onChange={(e) => setF({ ...f, has_promo: e.target.checked })} /> Active promotion (allows urgency wording)</label>
        <label className="text-xs">Image (PNG/JPG, ≤5 MB)<input type="file" accept="image/png,image/jpeg" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></label>
        <button className="btn w-full" disabled={busy || !f.headline || !f.primary_text} onClick={submit}>{busy ? "Reviewing… (checks → judge → vision → fix loop)" : "Review ad"}</button>
        <Err e={err} />
      </div>
      <div>{res ? <ReviewCard r={res} /> : <p className="text-sm text-slate-500">Code checks the hard rules, the model judges tone and visuals, a person approves. Nothing is auto-approved.</p>}</div>
    </div>
  );
}
