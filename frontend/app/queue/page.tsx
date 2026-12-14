"use client";
import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { useRuleNames } from "@/lib/rules";
import { api } from "@/lib/api";
import { Empty, Err, PageHeader, Stat } from "@/components/Shell";
import ReviewCard from "@/components/ReviewCard";

/** What a waiting ad needs from the reviewer, from its latest results. */
function kindOf(r: any): "ready" | "fix" | "person" {
  const last = r.results.filter((x: any) => x.attempt === r.attempts);
  if (last.some((x: any) => x.verdict === "fail")) return "fix";
  if (r.status === "NEEDS_HUMAN" || (r.detail?.errors?.length ?? 0) > 0 || last.length === 0 || last.some((x: any) => x.verdict !== "pass")) return "person";
  return "ready";
}
const KIND = {
  ready: { dot: "bg-ok", label: "Ready to approve" },
  fix: { dot: "bg-bad", label: "Breaks a rule" },
  person: { dot: "bg-warn", label: "Needs your judgement" },
} as const;

function ago(iso: string) {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 1) return "just now"; if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60); if (h < 24) return `${h} h ago`;
  return `${Math.round(h / 24)} d ago`;
}

const FILTERS: [string, string][] = [["all", "All"], ["ready", "Ready"], ["fix", "Breaks a rule"], ["person", "Needs judgement"]];

export default function Queue() {
  const name = useRuleNames();
  const [items, setItems] = useState<any[] | null>(null); const [err, setErr] = useState("");
  const [sel, setSel] = useState<string | null>(null); const [f, setF] = useState("all"); const [q, setQ] = useState("");
  const [m, setM] = useState<any>(null); const [total, setTotal] = useState<number | null>(null);
  const [ov, setOv] = useState({ rule: "", reason: "" }); const [busy, setBusy] = useState(false); const [flash, setFlash] = useState("");
  const load = () => api("/queue").then((xs: any[]) => { setItems(xs); return xs; }).catch((e) => { setErr(e.message); return []; });
  useEffect(() => {
    load().then((xs) => xs[0] && setSel(xs[0].id));
    api("/evals").then((e: any[]) => setM(e[0]?.metrics ?? null)).catch(() => {});
    api("/reviews").then((rs: any[]) => setTotal(rs.length)).catch(() => {});
  }, []);

  const shown = useMemo(() => (items ?? []).filter((r) => (f === "all" || kindOf(r) === f) && (!q || (r.detail?.final_ad?.headline ?? r.ad.headline).toLowerCase().includes(q.toLowerCase()))), [items, f, q]);
  const cur = (items ?? []).find((r) => r.id === sel) ?? shown[0];
  const count = (k: string) => (items ?? []).filter((r) => k === "all" || kindOf(r) === k).length;

  const act = async (action: string, extra: any = {}) => {
    if (!cur) return;
    setErr(""); setBusy(true);
    const idx = shown.findIndex((r) => r.id === cur.id);
    try {
      await api(`/reviews/${cur.id}/decision`, { json: { action, ...extra }, idem: true });
      setFlash(action === "APPROVE" ? "Approved. It is now in Approved ads." : action === "REJECT" ? "Sent back." : "Thanks, your feedback was recorded.");
      setOv({ rule: "", reason: "" });
      const xs = await load();
      if (action !== "OVERRIDE") { const rest = xs.filter((r: any) => r.id !== cur.id); setSel((rest[Math.min(idx, rest.length - 1)] ?? null)?.id ?? null); }
    } catch (e: any) { setErr(e.message); }
    setBusy(false); setTimeout(() => setFlash(""), 2500);
  };

  return (
    <>
      <PageHeader eyebrow="Waiting for you" title="Waiting for your decision" sub="Pick an ad on the left to see why it was flagged and what we changed. Nothing goes live until you approve it." />
      <Err e={err} />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <Stat label="Rule-breaking ads let through" value={m ? m.hard_false_passes : "–"} hint="In testing. Should always be 0" tone={m && m.hard_false_passes ? "bad" : undefined} />
        <Stat label="Matches your team" value={m ? `${Math.round(m.verdict_agreement * 100)}%` : "–"} hint={m ? `on ${m.n_ads} test ads` : "No test run yet"} />
        <Stat label="Cost per ad" value={m?.cost_per_ad_usd != null ? `$${m.cost_per_ad_usd.toFixed(4)}` : "–"} hint="to check one ad" />
        <Stat label="Checked so far" value={total ?? "–"} hint={`${items?.length ?? 0} waiting for a decision`} />
      </div>
      {items === null ? <div className="skeleton h-96" /> : items.length === 0 ? <Empty title="You're all caught up" sub="Checked ads that need your approval will appear here." /> : (
        <div className="grid lg:grid-cols-[340px_1fr] gap-5 items-start">
          {/* Inbox */}
          <aside className="card !p-0 overflow-hidden lg:sticky lg:top-6">
            <div className="p-3 border-b border-sand-200 space-y-2.5">
              <label className="flex items-center gap-2 rounded-lg border border-sand-200 bg-sand-50 px-3 py-2 focus-within:border-accent"><Search size={16} className="text-ink-mute" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search headlines" className="bg-transparent outline-none text-[14.5px] w-full" /></label>
              <div className="flex flex-wrap gap-1.5">{FILTERS.map(([k, l]) => (
                <button key={k} onClick={() => setF(k)} className={`rounded-full px-3 py-1 text-[13px] font-medium border transition ${f === k ? "bg-accent text-white border-accent" : "bg-sand-50 border-sand-300 text-ink-soft hover:border-ink-mute/50"}`}>
                  {l} <span className={f === k ? "text-white/70" : "text-ink-mute"}>{count(k)}</span></button>))}</div>
            </div>
            <ul className="max-h-[calc(100vh-220px)] overflow-y-auto">
              {shown.length === 0 && <li className="p-6 text-center text-ink-mute text-[14px]">No ads match.</li>}
              {shown.map((r) => {
                const k = KIND[kindOf(r)]; const on = cur?.id === r.id;
                const h = r.detail?.final_ad?.headline ?? r.ad.headline;
                return (
                  <li key={r.id}>
                    <button onClick={() => setSel(r.id)} className={`w-full text-left flex items-center gap-3 px-4 py-3 border-b border-sand-200 transition relative ${on ? "bg-beige-100" : "hover:bg-sand-100/70"}`}>
                      {on && <i className="absolute left-0 top-0 bottom-0 w-[3px] bg-accent" />}
                      <span title={k.label} className={`w-2.5 h-2.5 shrink-0 rounded-full ${k.dot}`} />
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold text-[14.5px] truncate">{h}</span>
                        <span className="block text-[13px] text-ink-mute truncate">{k.label}{r.attempts > 0 ? " · fixed by us" : ""} · {ago(r.created_at)}</span>
                      </span>
                    </button>
                  </li>);
              })}
            </ul>
          </aside>

          {/* Detail */}
          <section className="min-w-0">
            {flash && <div className="mb-3 rounded-xl bg-ok-bg text-ok px-4 py-2.5 text-[14.5px] font-medium">{flash}</div>}
            {cur ? (
              <ReviewCard key={cur.id} r={cur}>
                <div className="flex flex-wrap gap-3 items-center">
                  <button className="btn !px-6" disabled={busy || kindOf(cur) === "fix" || cur.verdict !== "PASS"} title={kindOf(cur) === "fix" ? "This ad still breaks a rule, so it can only be sent back" : ""} onClick={() => act("APPROVE")}>Approve</button>
                  <button className="btn-ghost" disabled={busy} onClick={() => act("REJECT", { reason: "rejected by reviewer" })}>Send back</button>
                  <details className="ml-auto">
                    <summary className="cursor-pointer text-[14.5px] link list-none">Think a result is wrong?</summary>
                    <div className="flex flex-wrap gap-2 mt-3">
                      <select className="input !w-auto !py-2" value={ov.rule} onChange={(e) => setOv({ ...ov, rule: e.target.value })}>
                        <option value="">Choose the rule…</option>{[...new Set(cur.results.map((x: any) => x.rule_key))].map((k: any) => <option key={k} value={k}>{name(k)}</option>)}
                      </select>
                      <input className="input !w-64 !py-2" placeholder="Tell us why" value={ov.reason} onChange={(e) => setOv({ ...ov, reason: e.target.value })} />
                      <button className="btn-ghost" disabled={busy || !ov.rule || !ov.reason} onClick={() => act("OVERRIDE", { rule_key: ov.rule, reason: ov.reason })}>Send feedback</button>
                    </div>
                  </details>
                </div>
              </ReviewCard>) : <Empty title="Pick an ad" sub="Choose an ad from the list to review it." />}
          </section>
        </div>)}
    </>
  );
}
