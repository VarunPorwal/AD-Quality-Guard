"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Err } from "@/components/Shell";
import ReviewCard from "@/components/ReviewCard";

export default function Queue() {
  const [items, setItems] = useState<any[]>([]); const [err, setErr] = useState("");
  const [ov, setOv] = useState<Record<string, { rule: string; reason: string }>>({});
  const load = () => api("/queue").then(setItems).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);
  const act = async (id: string, action: string, extra: any = {}) => {
    setErr("");
    try { await api(`/reviews/${id}/decision`, { json: { action, ...extra }, idem: true }); load(); } catch (e: any) { setErr(e.message); }
  };
  return (
    <div className="space-y-4">
      <h2 className="font-semibold">Approval queue</h2><Err e={err} />
      {items.length === 0 && <p className="text-sm text-slate-500">Nothing waiting.</p>}
      {items.map((r) => {
        const o = ov[r.id] ?? { rule: "", reason: "" };
        return (
          <div key={r.id} className="space-y-2">
            <ReviewCard r={r} />
            <div className="card flex flex-wrap gap-2 items-center">
              <button className="btn" disabled={r.verdict !== "PASS"} title={r.verdict !== "PASS" ? "Only ads that passed all rules in code can be approved" : ""} onClick={() => act(r.id, "APPROVE")}>Approve</button>
              <button className="btn-ghost" onClick={() => act(r.id, "REJECT", { reason: "rejected by reviewer" })}>Reject</button>
              <span className="text-slate-300">|</span>
              <select className="input !w-28" value={o.rule} onChange={(e) => setOv({ ...ov, [r.id]: { ...o, rule: e.target.value } })}>
                <option value="">rule…</option>{[...new Set(r.results.map((x: any) => x.rule_key))].map((k: any) => <option key={k}>{k}</option>)}
              </select>
              <input className="input !w-64" placeholder="why the verdict is wrong" value={o.reason} onChange={(e) => setOv({ ...ov, [r.id]: { ...o, reason: e.target.value } })} />
              <button className="btn-ghost" disabled={!o.rule || !o.reason} onClick={() => act(r.id, "OVERRIDE", { rule_key: o.rule, reason: o.reason })}>Override rule verdict</button>
            </div>
          </div>);
      })}
    </div>
  );
}
