"use client";
import { useEffect, useRef, useState } from "react";
import { api, apiStream } from "@/lib/api";
import { Empty, Err, PageHeader } from "@/components/Shell";
import ReviewCard from "@/components/ReviewCard";
import DecisionBar from "@/components/DecisionBar";
import ReviewProgress, { Progress, applyEvent, startProgress } from "@/components/ReviewProgress";

export default function Review() {
  const [f, setF] = useState({ headline: "", primary_text: "", cta: "Shop now", has_promo: false });
  const [file, setFile] = useState<File | null>(null);
  const [res, setRes] = useState<any>(null); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const [prog, setProg] = useState<Progress | null>(null); const [elapsed, setElapsed] = useState(0); const t0 = useRef(0);
  useEffect(() => {
    if (!busy) return;
    const id = setInterval(() => setElapsed(Date.now() - t0.current), 100);
    return () => clearInterval(id);
  }, [busy]);
  const form = () => {
    const fd = new FormData();
    Object.entries(f).forEach(([k, v]) => fd.append(k, String(v)));
    if (file) fd.append("image", file);
    return fd;
  };
  const submit = async () => {
    setBusy(true); setErr(""); setRes(null); t0.current = Date.now(); setElapsed(0); setProg(startProgress(!!file));
    try {
      const streamed = await apiStream("/reviews/stream", form(), (e) => {
        setProg((p) => (p ? applyEvent(p, e) : p));
        if (e.done) setRes(e.review);
      });
      if (!streamed) { setProg(null); setRes(await api("/reviews", { form: form() })); }   // older API without live steps
    } catch (e: any) { setErr(e.message); setProg(null); }
    setBusy(false);
  };
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const n = (s: string, max: number) => <span className={s.length > max ? "text-bad" : "text-ink-mute"}>{s.length}/{max}</span>;
  return (
    <>
      <PageHeader eyebrow="Review" title="Check an ad" sub="Paste your ad copy, add the image if you have one, and get a clear answer in about 10 seconds." />
      <div className="grid xl:grid-cols-[380px_1fr] gap-6 items-start">
        <div className="card space-y-4">
          <div><div className="flex justify-between"><label className="label">Headline</label>{n(f.headline, 40)}</div><input className="input" value={f.headline} onChange={set("headline")} placeholder="Sleep cooler, wake brighter" /></div>
          <div><div className="flex justify-between"><label className="label">Primary text</label>{n(f.primary_text, 125)}</div><textarea className="input" rows={4} value={f.primary_text} onChange={set("primary_text")} placeholder="Breathable foams that keep you comfortable all night." /></div>
          <div><div className="flex justify-between"><label className="label">Call to action</label>{n(f.cta, 20)}</div><input className="input" value={f.cta} onChange={set("cta")} /></div>
          <label className="flex items-start gap-2.5 text-[13px] text-ink-soft cursor-pointer"><input type="checkbox" className="mt-1 accent-[#1F5FD1]" checked={f.has_promo} onChange={(e) => setF({ ...f, has_promo: e.target.checked })} />Active promotion (allows urgency wording)</label>
          <div><label className="label">Image (optional)</label>
            <input type="file" accept="image/png,image/jpeg" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="block w-full text-[13px] text-ink-mute file:mr-3 file:rounded-lg file:border-0 file:bg-beige-100 file:px-3.5 file:py-1.5 file:text-[12px] file:font-medium file:text-ink hover:file:bg-sand-300" />
            <p className="text-[11.5px] text-ink-mute mt-1.5">PNG or JPG, up to 5 MB.</p></div>
          <button className="btn-accent w-full !py-2.5" disabled={busy || !f.headline || !f.primary_text} onClick={submit}>{busy ? "Checking…" : "Check this ad"}</button>
          <Err e={err} />
        </div>
        <div>
          {prog && <div className="mb-5"><ReviewProgress p={prog} elapsed={elapsed} /></div>}
          {busy && !res ? <div className="skeleton h-64" />
            : res ? <ReviewCard key={res.id} r={res}><DecisionBar r={res} /></ReviewCard> : !prog && <Empty title="Your result will appear here" sub="You'll see a pass or fail, the exact words that caused any problem, and a suggested fix." />}
        </div>
      </div>
    </>
  );
}
