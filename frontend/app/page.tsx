"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, BookOpenCheck, ClipboardCheck, Highlighter, ShieldCheck, Sparkles, Timer, UserCheck, Wand2 } from "lucide-react";
import { api } from "@/lib/api";
import { Chip, Err } from "@/components/Shell";
import { useRuleNames } from "@/lib/rules";

const PROMISES: [any, string][] = [[Timer, "Answers in about 10 seconds"], [Highlighter, "Exact words highlighted"], [Wand2, "One-click suggested fixes"], [UserCheck, "A person always approves"]];

/** Illustrative ad preview for the hero: shows what a checked ad looks like. */
function HeroPreview() {
  return (
    <div className="relative w-[420px] max-w-full">
      <div className="absolute -inset-6 rounded-[32px] bg-white/30 blur-2xl" />
      <div className="relative bg-white rounded-2xl shadow-pop overflow-hidden rotate-[1.5deg]">
        <div className="band-label">Ad preview</div>
        <div className="h-40" style={{ background: "linear-gradient(160deg,#E9DFCF 0%,#CDB894 100%)" }}>
          <svg viewBox="0 0 420 160" className="w-full h-full">
            <rect x="60" y="44" width="300" height="40" rx="10" fill="#D8C6A6" opacity=".55" />
            <rect x="70" y="92" width="280" height="34" rx="8" fill="#F7F4EF" />
            <rect x="70" y="118" width="280" height="14" rx="4" fill="#3A3D4A" />
            <rect x="92" y="78" width="70" height="20" rx="10" fill="#FFFFFF" />
            <rect x="258" y="78" width="70" height="20" rx="10" fill="#FFFFFF" />
          </svg>
        </div>
        <div className="p-5">
          <div className="font-serif font-bold text-[20px] leading-snug">Sleep cooler, wake brighter</div>
          <p className="text-ink-soft text-[14.5px] mt-1">Breathable foams that keep you comfortable all night. <mark className="bg-[#F6DFA4] rounded px-0.5">100-night trial</mark>.</p>
          <div className="mt-4 flex items-center justify-between">
            <span className="rounded-md bg-navy text-white text-[13px] px-3 py-1">Shop now</span>
            <Chip v="PASS">Passed 15 of 15 rules</Chip>
          </div>
        </div>
      </div>
      <div className="absolute -left-10 top-14 w-24 h-24 rounded-full bg-navy text-white grid place-items-center text-center shadow-pop -rotate-12 border-4 border-gold-light">
        <div className="leading-tight"><ShieldCheck size={20} className="mx-auto text-gold-light" /><div className="text-[11px] font-bold uppercase mt-0.5">Person<br />approved</div></div>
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
  const [err, setErr] = useState("");

  useEffect(() => {
    Promise.all([api("/reviews"), api("/queue"), api("/metrics/rules").catch(() => [])])
      .then(([c, qu, r]) => { setRecent(c.slice(0, 5)); setQ(qu); setRules(r.slice(0, 4)); })
      .catch((e) => setErr(e.message));
    api("/evals").then((e: any[]) => setAgree(e[0]?.metrics?.verdict_agreement ?? null)).catch(() => {});
  }, []);

  const tasks: { band: string; icon: any; title: string; text: string; cta: string; href: string; primary?: boolean }[] = [
    { band: "Start here", icon: Sparkles, title: "Check a new ad", text: "Paste the copy, add the image, and get a clear pass or fail with the reason.", cta: "Check an ad", href: "/review", primary: true },
    { band: q.length ? `${q.length} need${q.length === 1 ? "s" : ""} you` : "All caught up", icon: ClipboardCheck, title: "Waiting for you", text: q.length ? "Ads that have been checked and need a person to approve, edit or send back." : "Nothing is waiting. New ads show up here once they are checked.", cta: q.length ? "Review now" : "Open the list", href: "/queue" },
    { band: "Know before you write", icon: BookOpenCheck, title: "Our ad rules", text: "Every rule in plain words, with an example of what passes and what does not.", cta: "Read the rules", href: "/rulebook" },
  ];

  return (
    <>
      <section className="relative w-screen left-1/2 -translate-x-1/2 overflow-hidden" style={{ background: "linear-gradient(100deg, #CDB894 0%, #E2D3BA 42%, #EFE6D8 100%)" }}>
        <div className="absolute inset-0 pointer-events-none" style={{ background: "radial-gradient(700px 320px at 80% 30%, rgba(255,255,255,.6), transparent 70%)" }} />
        <div className="relative max-w-[1280px] mx-auto px-6 py-16 grid lg:grid-cols-[1.15fr_1fr] gap-12 items-center">
          <div>
            <h1 className="text-[52px] leading-[1.08]">Every ad, checked before it goes live.</h1>
            <p className="text-[19px] text-ink-soft mt-4 max-w-xl">Paste your ad and get a clear answer in seconds: what passes, what breaks a rule, and a fix you can accept with one click.</p>
            <div className="mt-4 text-[17px] font-medium text-ink flex items-center gap-2">
              <span className="text-gold tracking-[2px]">★★★★★</span>
              {agree != null ? <>Agrees with our reviewers on {Math.round(agree * 100)}% of ads</> : <>Built on our brand and legal rules</>}
            </div>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/review" className="btn !px-7 !py-3.5 !text-[16.5px]">Check an ad <ArrowRight size={18} /></Link>
              {q.length > 0 && <Link href="/queue" className="btn-ghost !px-7 !py-3.5 !text-[16.5px] !bg-white/70">Review {q.length} waiting</Link>}
            </div>
          </div>
          <div className="hidden lg:flex justify-center"><HeroPreview /></div>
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
            <Link key={t.title} href={t.href} className="group bg-white rounded-2xl shadow-soft border border-sand-200/80 overflow-hidden flex flex-col hover:-translate-y-1 hover:shadow-pop transition duration-300">
              <div className={`band-label ${t.primary ? "!bg-navy !text-white !border-navy" : ""}`}>{t.band}</div>
              <div className="p-6 flex-1 flex flex-col">
                <span className={`w-12 h-12 rounded-xl grid place-items-center ${t.primary ? "bg-gold-bg text-gold" : "bg-cloud-50 text-navy"}`}><t.icon size={24} strokeWidth={1.6} /></span>
                <h3 className="text-[24px] mt-4">{t.title}</h3>
                <p className="text-ink-soft mt-1.5 flex-1">{t.text}</p>
                <span className={`mt-5 ${t.primary ? "btn" : "btn-ghost"} w-full`}>{t.cta} <ArrowRight size={16} className="group-hover:translate-x-1 transition" /></span>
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
                <span className="flex gap-2 shrink-0"><Chip v={r.verdict}>{r.verdict === "PASS" ? "Passed" : r.verdict === "FAIL" ? "Needs changes" : r.verdict ?? "—"}</Chip>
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
