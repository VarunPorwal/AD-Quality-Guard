"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, Clock, Highlighter, PenLine, UserCheck } from "lucide-react";
import { api } from "@/lib/api";
import { Chip, Err } from "@/components/Shell";
import { useRuleNames } from "@/lib/rules";

const PROMISES: [any, string][] = [[Clock, "Answers in about 10 seconds"], [Highlighter, "Exact words highlighted"], [PenLine, "Suggested rewrites"], [UserCheck, "A person always approves"]];

/** The most recent real ad the team checked, shown as it was reviewed. */
function LastChecked({ r }: { r: any }) {
  if (!r) return null;
  const ad = r.detail?.final_ad ?? r.ad ?? { headline: r.headline, primary_text: "", cta: "" };
  return (
    <div className="w-[440px] max-w-full bg-white rounded-2xl shadow-soft border border-sand-200/80 overflow-hidden">
      <div className="band-label">Last ad checked</div>
      <div className="p-6">
        <div className="font-serif font-bold text-[22px] leading-snug">{ad.headline}</div>
        {ad.primary_text && <p className="text-ink-soft text-[15.5px] mt-1.5">{ad.primary_text}</p>}
        {ad.cta && <span className="inline-block mt-4 rounded-md bg-navy text-white text-[13.5px] px-3 py-1">{ad.cta}</span>}
      </div>
      <div className="px-6 py-3.5 border-t border-sand-200 bg-sand-100/60 flex items-center justify-between text-[14px]">
        <Chip v={r.verdict}>{r.verdict === "PASS" ? (r.attempts > 0 ? "Passed after our suggested fix" : "Passed") : r.verdict === "FAIL" ? "Needs changes" : "Needs a person"}</Chip>
        <Link href="/queue" className="link">Open</Link>
      </div>
    </div>
  );
}

export default function Home() {
  const name = useRuleNames();
  const [recent, setRecent] = useState<any[]>([]);
  const [q, setQ] = useState<any[]>([]);
  const [rules, setRules] = useState<any[]>([]);
  const [agree, setAgree] = useState<number | null>(null);
  const [last, setLast] = useState<any>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    Promise.all([api("/reviews"), api("/queue"), api("/metrics/rules").catch(() => [])])
      .then(([c, qu, r]) => { setRecent(c.slice(0, 5)); if (c[0]) api(`/reviews/${c[0].id}`).then(setLast).catch(() => {}); setQ(qu); setRules(r.slice(0, 4)); })
      .catch((e) => setErr(e.message));
    api("/evals").then((e: any[]) => setAgree(e[0]?.metrics?.verdict_agreement ?? null)).catch(() => {});
  }, []);

  const tasks: { band: string; title: string; text: string; cta: string; href: string; primary?: boolean }[] = [
    { band: "Start here", title: "Check a new ad", text: "Paste the copy, add the image, and get a clear pass or fail with the reason.", cta: "Check an ad", href: "/review", primary: true },
    { band: q.length ? `${q.length} need${q.length === 1 ? "s" : ""} you` : "All caught up", title: "Waiting for you", text: q.length ? "Ads that have been checked and need a person to approve, edit or send back." : "Nothing is waiting. New ads show up here once they are checked.", cta: q.length ? "Review now" : "Open the list", href: "/queue" },
    { band: "Know before you write", title: "Our ad rules", text: "Every rule in plain words, with an example of what passes and what does not.", cta: "Read the rules", href: "/rulebook" },
  ];

  return (
    <>
      <section className="relative w-screen left-1/2 -translate-x-1/2 overflow-hidden" style={{ background: "#E4D7C1" }}>
        <div className="relative max-w-[1280px] mx-auto px-6 py-16 grid lg:grid-cols-[1.15fr_1fr] gap-12 items-center">
          <div>
            <h1 className="text-[52px] leading-[1.08]">Every ad, checked before it goes live.</h1>
            <p className="text-[19px] text-ink-soft mt-4 max-w-xl">Paste your ad and get a clear answer in seconds: what passes, what breaks a rule, and a fix you can accept with one click.</p>
            {agree != null && <p className="mt-4 text-[16px] text-ink-soft">In testing, it agreed with our reviewers on <b className="text-ink">{Math.round(agree * 100)}%</b> of ads.</p>}
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/review" className="btn !px-7 !py-3.5 !text-[16.5px]">Check an ad <ArrowRight size={18} /></Link>
              {q.length > 0 && <Link href="/queue" className="btn-ghost !px-7 !py-3.5 !text-[16.5px] !bg-white/70">Review {q.length} waiting</Link>}
            </div>
          </div>
          <div className="hidden lg:flex justify-end"><LastChecked r={last} /></div>
        </div>
      </section>

      <section className="w-screen relative left-1/2 -translate-x-1/2 bg-navy text-white">
        <div className="max-w-[1280px] mx-auto px-6 py-4 grid grid-cols-2 md:grid-cols-4 gap-4">
          {PROMISES.map(([I, t]) => <div key={t} className="flex items-center justify-center gap-3 text-[16.5px]"><I size={22} strokeWidth={1.5} className="text-gold-light shrink-0" />{t}</div>)}
        </div>
      </section>

      <Err e={err} />

      <section className="pt-14">
        <h2 className="text-[36px] text-center">What would you like to do?</h2>
        <p className="text-center text-[17px] mt-2 text-ink-soft">New here? <Link href="/workflow" className="link">See how a check works</Link> <ArrowRight size={16} className="inline -mt-0.5" /></p>
        <div className="grid md:grid-cols-3 gap-5 mt-8">
          {tasks.map((t) => (
            <Link key={t.title} href={t.href} className="group bg-white rounded-2xl shadow-soft border border-sand-200/80 overflow-hidden flex flex-col hover:border-navy/40 transition">
              <div className={`band-label ${t.primary ? "!bg-navy !text-white !border-navy" : ""}`}>{t.band}</div>
              <div className="p-6 flex-1 flex flex-col">
                <h3 className="text-[24px]">{t.title}</h3>
                <p className="text-ink-soft mt-1.5 flex-1">{t.text}</p>
                <span className={`mt-5 ${t.primary ? "btn" : "btn-ghost"} w-full`}>{t.cta} <ArrowRight size={16} /></span>
              </div>
            </Link>))}
        </div>
      </section>

      <section className="grid lg:grid-cols-[1.6fr_1fr] gap-5 mt-12 items-start">
        <div className="card !p-0 overflow-hidden">
          <div className="px-6 py-4 border-b border-sand-200 flex items-center justify-between"><h3 className="text-[22px]">Recently checked</h3><Link href="/queue" className="link text-[14.5px]">See all</Link></div>
          {recent.length === 0 ? <p className="p-6 text-ink-mute">No ads yet. <Link href="/review" className="link">Check your first one</Link>.</p> : (
            <ul>{recent.map((r) => (
              <li key={r.id} className="border-t first:border-t-0 border-sand-200 px-6 py-3.5 flex items-center gap-4 justify-between">
                <span className="font-medium text-[16px] truncate">{r.headline}</span>
                <span className="flex gap-2 shrink-0"><Chip v={r.verdict}>{r.verdict === "PASS" ? (r.attempts > 0 ? "Passed after fix" : "Passed") : r.verdict === "FAIL" ? "Needs changes" : r.verdict ?? "—"}</Chip>
                  <Chip v={r.status}>{r.status === "AWAITING_APPROVAL" ? "Waiting for approval" : r.status.replace("_", " ").toLowerCase()}</Chip></span>
              </li>))}</ul>)}
        </div>
        <div className="card">
          <div className="eyebrow mb-1">Before you write</div>
          <h3 className="text-[22px]">Most common reasons ads get stopped</h3>
          {rules.length === 0 ? <p className="text-ink-mute mt-3">No problems found yet.</p> : (
            <ol className="mt-4 space-y-3">{rules.map((r, i) => (
              <li key={r.rule} className="flex items-start gap-3">
                <span className="w-7 h-7 shrink-0 rounded-full bg-beige-100 border border-beige-200 grid place-items-center font-serif font-bold text-[14px]">{i + 1}</span>
                <span className="text-[16px] pt-0.5">{name(r.rule)}</span>
              </li>))}</ol>)}
          <Link href="/rulebook" className="link text-[14.5px] inline-block mt-5">See every rule</Link>
        </div>
      </section>
    </>
  );
}
