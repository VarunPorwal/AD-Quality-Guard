"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { Chip, Empty, Err, PageHeader } from "@/components/Shell";
import { useRuleNames } from "@/lib/rules";

type Ev = { at: string; actor: string; event: string; entity: string; entity_id: string; data: any; headline?: string; eval?: any };

const FILTERS: [string, string, (e: Ev) => boolean][] = [
  ["all", "Everything", () => true],
  ["tests", "Accuracy tests", (e) => e.event === "eval.run" || e.event.startsWith("golden.")],
  ["decisions", "Approvals", (e) => ["review.approve", "review.reject", "review.override"].includes(e.event)],
  ["checks", "Ads checked", (e) => e.event === "review.state"],
  ["rules", "Rule changes", (e) => e.event.startsWith("rule")],
  ["problems", "Problems", (e) => e.event === "review.error"],
];

const WHO: Record<string, string> = { system: "Checker", creative_lead: "Creative lead", reviewer: "Reviewer", viewer: "Viewer" };
const pct = (x?: number | null) => (x == null ? "–" : `${Math.round(x * 100)}%`);
const time = (d: Date) => d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const day = (d: Date) => {
  const t = new Date(); const y = new Date(); y.setDate(t.getDate() - 1);
  if (d.toDateString() === t.toDateString()) return "Today";
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  return d.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" });
};

function describe(e: Ev, name: (id: string) => string): { text: React.ReactNode; tone: string; tag: string } {
  const ad = e.headline ? <b className="font-semibold">&ldquo;{e.headline}&rdquo;</b> : "an ad";
  switch (e.event) {
    case "review.state": {
      const s = e.data?.status;
      if (s === "AWAITING_APPROVAL") return { text: <>Checked {ad}. It passed and is waiting for approval.</>, tone: "good", tag: "Checked" };
      if (s === "NEEDS_HUMAN") return { text: <>Checked {ad}. It needs a person to decide.</>, tone: "warn", tag: "Checked" };
      return { text: <>Checked {ad}.</>, tone: "neutral", tag: "Checked" };
    }
    case "review.approve": return { text: <>Approved {ad}.</>, tone: "good", tag: "Approved" };
    case "review.reject": return { text: <>Sent back {ad}.</>, tone: "bad", tag: "Sent back" };
    case "review.override": return { text: <>Disagreed with the result for <b className="font-semibold">{name(e.data?.rule)}</b> on {ad}{e.data?.reason ? <>: &ldquo;{e.data.reason}&rdquo;</> : "."}</>, tone: "warn", tag: "Feedback" };
    case "review.error": return { text: <>Could not finish checking {ad}, so it went to a person.</>, tone: "bad", tag: "Problem" };
    case "eval.run": {
      const m = e.eval ?? {};
      return { text: <>Ran the accuracy test on {m.n_ads ?? "the"} ads. It matched the team on <b className="font-semibold">{pct(m.verdict_agreement ?? e.data?.agreement)}</b>{m.hard_false_passes != null && <>, and let through <b className="font-semibold">{m.hard_false_passes}</b> rule-breaking ads</>}.</>, tone: m.hard_false_passes ? "bad" : "good", tag: "Accuracy test" };
    }
    case "rule.edited": return { text: <>Edited <b className="font-semibold">{name(e.data?.rule)}</b> in draft version {e.entity_id}.</>, tone: "info", tag: "Rule change" };
    case "rulebook.compiled": return { text: <>Created draft rules version {e.entity_id} ({e.data?.rules} rules).</>, tone: "info", tag: "Rule change" };
    case "rulebook.published": return { text: <>Published rules version {e.entity_id}. It is now live.</>, tone: "good", tag: "Rule change" };
    case "rulebook.rollback": return { text: <>Rolled the rules back to version {e.entity_id}.</>, tone: "warn", tag: "Rule change" };
    case "golden.accept": return { text: <>Added reviewer feedback to the test ads.</>, tone: "info", tag: "Accuracy test" };
    case "golden.dismiss": return { text: <>Dismissed a piece of reviewer feedback.</>, tone: "neutral", tag: "Accuracy test" };
    default: return { text: <>{e.event}</>, tone: "neutral", tag: "Other" };
  }
}

export default function Activity() {
  const name = useRuleNames();
  const [rows, setRows] = useState<Ev[] | null>(null); const [err, setErr] = useState(""); const [f, setF] = useState("all");
  useEffect(() => { api("/audit?limit=300").then(setRows).catch((e) => setErr(e.message.includes("403") || e.message.toLowerCase().includes("forbidden") ? "Only the creative lead can see the activity log. Switch role in the top right." : e.message)); }, []);
  const shown = useMemo(() => (rows ?? []).filter(FILTERS.find((x) => x[0] === f)![2]), [rows, f]);
  const groups = useMemo(() => {
    const g: [string, Ev[]][] = [];
    for (const e of shown) { const d = day(new Date(e.at)); const last = g[g.length - 1]; if (last && last[0] === d) last[1].push(e); else g.push([d, [e]]); }
    return g;
  }, [shown]);
  const count = (fn: (e: Ev) => boolean) => (rows ?? []).filter(fn).length;

  return (
    <>
      <PageHeader eyebrow="Activity" title="Everything that happened" sub="Every ad checked, every decision, every rule change and every accuracy test, newest first. This log can't be edited or deleted." />
      <Err e={err} />
      <div className="flex flex-wrap gap-2 mb-6">
        {FILTERS.map(([k, l, fn]) => (
          <button key={k} onClick={() => setF(k)} className={`rounded-full px-4 py-2 text-[14.5px] font-medium border transition ${f === k ? "bg-accent text-white border-accent" : "bg-sand-50 text-ink border-sand-300 hover:border-navy/50"}`}>
            {l}{rows && <span className={`ml-2 ${f === k ? "text-white/70" : "text-ink-mute"}`}>{count(fn)}</span>}
          </button>))}
      </div>
      {rows === null && !err ? <div className="skeleton h-64" /> : shown.length === 0 ? <Empty title="Nothing here yet" sub="Activity will appear as soon as ads are checked or tests are run." /> : (
        <div className="space-y-8 max-w-[960px]">
          {groups.map(([d, evs]) => (
            <section key={d}>
              <h2 className="text-[22px] mb-3">{d}</h2>
              <ol className="card !p-0 overflow-hidden">
                {evs.map((e, i) => {
                  const x = describe(e, name);
                  return (
                    <li key={i} className="flex gap-4 items-start px-6 py-4 border-t first:border-t-0 border-sand-200">
                      <span className="w-14 shrink-0 text-ink-mute text-[14px] pt-0.5 tabular-nums">{time(new Date(e.at))}</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-[15.5px]">{x.text}</p>
                        <p className="text-[13.5px] text-ink-mute mt-0.5">by {WHO[e.actor] ?? e.actor}
                          {e.entity === "review" && <> · <Link href="/queue" className="link font-medium">Waiting list</Link></>}
                          {e.event === "eval.run" && <> · <Link href="/evals" className="link font-medium">See results</Link></>}
                          {e.event === "review.error" && e.data?.error && <> · <span title={e.data.error} className="underline decoration-dotted cursor-help">technical detail</span></>}</p>
                      </div>
                      <Chip tone={x.tone}>{x.tag}</Chip>
                    </li>);
                })}
              </ol>
            </section>))}
        </div>)}
    </>
  );
}
