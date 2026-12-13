"use client";
import { useState } from "react";
import { BadgeCheck, Quote, Repeat, ShieldAlert } from "lucide-react";
import PipelineGraph, { NODE_INFO } from "@/components/PipelineGraph";
import { PageHeader } from "@/components/Shell";

const PROMISES: [any, string, string][] = [
  [BadgeCheck, "A person always decides", "The checker suggests; clear rules are enforced automatically; a person approves before anything goes live."],
  [ShieldAlert, "When unsure, it asks", "If anything goes wrong or the checker isn't confident, the ad goes to a person. It never passes by default."],
  [Quote, "Every problem is quoted", "A flagged issue always shows the exact words from your ad, so you know what to change."],
  [Repeat, "At most two suggested fixes", "If the checker can't fix an ad in two tries, it stops and hands it to you."],
];

export default function Workflow() {
  const [sel, setSel] = useState<string | null>(null);
  const info = sel ? NODE_INFO[sel] : null;
  return (
    <>
      <PageHeader eyebrow="How it works" title="What happens when you check an ad" sub="Every ad follows the same steps. Click any step on the map to see what it does." />
      <PipelineGraph height={430} selectable onSelect={setSel} steps={[]} />
      <div className="mt-5 min-h-[92px]">
        {info ? <div className="card flex gap-6 items-start flex-wrap"><div><div className="eyebrow">{info.kind}</div><h3 className="text-[24px]">{info.label}</h3><div className="text-[14px] text-ink-mute">{info.sub}</div></div><p className="text-ink-soft text-[16px] max-w-3xl">{info.about}</p></div>
          : <p className="text-center text-ink-mute text-[15px] pt-6">Tip: click a step above to learn what it does.</p>}
      </div>
      <h2 className="text-[32px] text-center mt-10">Our promises</h2>
      <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-5 mt-7">
        {PROMISES.map(([I, t, d]) => (
          <div key={t} className="card"><span className="w-11 h-11 rounded-xl bg-gold-bg text-gold grid place-items-center"><I size={22} strokeWidth={1.6} /></span>
            <h3 className="text-[20px] mt-4">{t}</h3><p className="text-ink-soft mt-1.5">{d}</p></div>))}
      </div>
    </>
  );
}
