"use client";
import { useEffect, useState } from "react";
import { useRuleNames } from "@/lib/rules";
import { api } from "@/lib/api";
import { Empty, Err, PageHeader } from "@/components/Shell";
import ReviewCard from "@/components/ReviewCard";

export default function Queue() {
  const name = useRuleNames();
  const [items, setItems] = useState<any[] | null>(null); const [err, setErr] = useState("");
  const [ov, setOv] = useState<Record<string, { rule: string; reason: string }>>({});
  const load = () => api("/queue").then(setItems).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);
  const act = async (id: string, action: string, extra: any = {}) => {
    setErr("");
    try { await api(`/reviews/${id}/decision`, { json: { action, ...extra }, idem: true }); load(); } catch (e: any) { setErr(e.message); }
  };
  return (
    <>
      <PageHeader eyebrow="Queue" title="Waiting on a *person*" sub="Nothing is auto-approved. Ads that did not pass every hard rule in code can only be rejected." />
      <Err e={err} />
      {items === null ? <div className="skeleton h-40" /> : items.length === 0 ? <Empty title="You're all caught up" sub="Reviews that pass, or that the system could not decide, land here." /> :
        <div className="space-y-8">{items.map((r) => {
          const o = ov[r.id] ?? { rule: "", reason: "" };
          const can = r.verdict === "PASS";
          return (
            <section key={r.id} className="space-y-3">
              <ReviewCard r={r} />
              <div className="card !py-3 flex flex-wrap gap-2 items-center">
                <button className="btn-accent" disabled={!can} title={can ? "" : "Only ads that passed all rules in code can be approved"} onClick={() => act(r.id, "APPROVE")}>Approve</button>
                <button className="btn-ghost" onClick={() => act(r.id, "REJECT", { reason: "rejected by reviewer" })}>Reject</button>
                <span className="w-px h-6 bg-sand-300 mx-2" />
                <select className="input !w-auto !py-1.5" value={o.rule} onChange={(e) => setOv({ ...ov, [r.id]: { ...o, rule: e.target.value } })}>
                  <option value="">Disagree with…</option>{[...new Set(r.results.map((x: any) => x.rule_key))].map((k: any) => <option key={k} value={k}>{name(k)}</option>)}
                </select>
                <input className="input !w-64 !py-1.5" placeholder="Why the verdict is wrong" value={o.reason} onChange={(e) => setOv({ ...ov, [r.id]: { ...o, reason: e.target.value } })} />
                <button className="btn-ghost" disabled={!o.rule || !o.reason} onClick={() => act(r.id, "OVERRIDE", { rule_key: o.rule, reason: o.reason })}>Override</button>
              </div>
            </section>);
        })}</div>}
    </>
  );
}
