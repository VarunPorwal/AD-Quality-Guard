"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, ClipboardCheck, Sparkles } from "lucide-react";
import { api } from "@/lib/api";
import { Chip, Err, PageHeader } from "@/components/Shell";

export default function Home() {
  const [recent, setRecent] = useState<any[]>([]);
  const [q, setQ] = useState<any[]>([]);
  const [rules, setRules] = useState<any[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [err, setErr] = useState("");

  useEffect(() => {
    Promise.all([api("/reviews"), api("/queue"), api("/metrics/rules").catch(() => [])])
      .then(([c, qu, r]) => { setRecent(c.slice(0, 6)); setQ(qu); setRules(r.slice(0, 3)); })
      .catch((e) => setErr(e.message));
    api("/rulebooks").then((vs: any[]) => api(`/rulebooks/${(vs.find((x) => x.status === "ACTIVE") ?? vs[0]).version}`))
      .then((rb: any) => setNames(Object.fromEntries(rb.rules.map((x: any) => [x.id, x.title])))).catch(() => {});
  }, []);

  return (
    <>
      <PageHeader eyebrow="Home" title="Is your ad ready to _go live?_"
        sub="Paste your ad. In seconds you get a clear pass or fail, the reason, and a fix you can accept with one click. Nothing goes out without a person's approval." />
      <Err e={err} />
      <div className="grid md:grid-cols-2 gap-4">
        <Link href="/review" className="group rounded-xl bg-[#060708] text-white p-7 flex flex-col justify-between min-h-[190px] hover:bg-[#0F1316] transition">
          <Sparkles className="text-gold" size={22} />
          <div>
            <div className="font-display font-semibold text-[30px] tracking-[-0.035em] leading-tight">Check a new ad</div>
            <div className="text-white/55 text-[14px] mt-1 flex items-center gap-1.5">Takes about 10 seconds <ArrowRight size={15} className="group-hover:translate-x-1 transition" /></div>
          </div>
        </Link>
        <Link href="/queue" className="group rounded-xl border border-sand-300 bg-white p-7 flex flex-col justify-between min-h-[190px] hover:border-ink transition">
          <ClipboardCheck className="text-cloud-700" size={22} />
          <div>
            <div className="font-display font-semibold text-[30px] tracking-[-0.035em] leading-tight">
              {q.length ? <><span className="text-cloud-700">{q.length}</span> waiting for you</> : "Nothing waiting"}
            </div>
            <div className="text-ink-mute text-[14px] mt-1 flex items-center gap-1.5">{q.length ? "Approve, edit or send back" : "You're all caught up"} <ArrowRight size={15} className="group-hover:translate-x-1 transition" /></div>
          </div>
        </Link>
      </div>

      <div className="grid lg:grid-cols-[1.7fr_1fr] gap-4 mt-4 items-start">
        <section className="card !p-0 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-sand-200"><h3 className="text-[16px]">Your recent ads</h3></div>
          {recent.length === 0 ? <p className="p-6 text-ink-mute">No ads yet. Check your first one above.</p> : (
            <ul>
              {recent.map((r) => (
                <li key={r.id} className="border-t first:border-t-0 border-sand-200 px-5 py-3 flex items-center gap-3 justify-between">
                  <span className="font-semibold truncate">{r.headline}</span>
                  <span className="flex gap-2 shrink-0"><Chip v={r.verdict}>{r.verdict ?? "—"}</Chip><Chip v={r.status}>{r.status.replace("_", " ").toLowerCase()}</Chip></span>
                </li>
              ))}
            </ul>
          )}
        </section>
        {rules.length > 0 && (
          <section className="card">
            <h3 className="text-[16px] mb-1">Common reasons ads get stopped</h3>
            <p className="text-ink-mute text-[13px] mb-3">Check these before you submit.</p>
            <ul className="space-y-2">
              {rules.map((r) => <li key={r.rule} className="flex justify-between text-[14px]"><span className="font-semibold">{names[r.rule] || r.rule}</span><span className="text-ink-mute tabular-nums">{r.fails}×</span></li>)}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}
