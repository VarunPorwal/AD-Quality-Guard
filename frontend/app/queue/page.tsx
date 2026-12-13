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
      <PageHeader eyebrow="Waiting for you" title="Waiting for your decision" sub="Each ad has been checked. Approve it, or send it back. Nothing goes live until you say so." />
      <Err e={err} />
      {items === null ? <div className="skeleton h-40" /> : items.length === 0 ? <Empty title="You're all caught up" sub="Checked ads that need your approval will appear here." /> :
        <div className="space-y-8 max-w-[1080px] mx-auto">{items.map((r) => {
          const o = ov[r.id] ?? { rule: "", reason: "" };
          const can = r.verdict === "PASS";
          return (
            <section key={r.id}>
              <ReviewCard r={r}>
                <div className="flex flex-wrap gap-3 items-center">
                  <button className="btn !px-6" disabled={!can} title={can ? "" : "This ad still breaks a rule, so it can only be sent back"} onClick={() => act(r.id, "APPROVE")}>Approve and publish</button>
                  <button className="btn-ghost" onClick={() => act(r.id, "REJECT", { reason: "rejected by reviewer" })}>Send back</button>
                  <details className="ml-auto group">
                    <summary className="cursor-pointer text-[14.5px] link list-none">Think a result is wrong?</summary>
                    <div className="flex flex-wrap gap-2 mt-3">
                      <select className="input !w-auto !py-2" value={o.rule} onChange={(e) => setOv({ ...ov, [r.id]: { ...o, rule: e.target.value } })}>
                        <option value="">Choose the rule…</option>{[...new Set(r.results.map((x: any) => x.rule_key))].map((k: any) => <option key={k} value={k}>{name(k)}</option>)}
                      </select>
                      <input className="input !w-64 !py-2" placeholder="Tell us why" value={o.reason} onChange={(e) => setOv({ ...ov, [r.id]: { ...o, reason: e.target.value } })} />
                      <button className="btn-ghost" disabled={!o.rule || !o.reason} onClick={() => act(r.id, "OVERRIDE", { rule_key: o.rule, reason: o.reason })}>Send feedback</button>
                    </div>
                  </details>
                </div>
              </ReviewCard>
            </section>);
        })}</div>}
    </>
  );
}
