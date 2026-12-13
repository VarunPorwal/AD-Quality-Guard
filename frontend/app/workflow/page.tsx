"use client";
import { useState } from "react";
import PipelineGraph, { NODE_INFO } from "@/components/PipelineGraph";
import { PageHeader } from "@/components/Shell";

export default function Workflow() {
  const [sel, setSel] = useState<string | null>(null);
  const info = sel ? NODE_INFO[sel] : null;
  return (
    <>
      <PageHeader eyebrow="Workflow" title="How every ad is *reviewed*" sub="The exact graph that runs in production. Click a step to see what it does. Drag to rearrange, scroll to zoom." />
      <div className="grid xl:grid-cols-[1fr_320px] gap-4">
        <PipelineGraph height={520} selectable onSelect={setSel} steps={[]} />
        <aside className="card">
          {info ? <><div className="label">{info.kind}</div><h3 className="text-[20px] mb-1">{info.label}</h3><div className="text-[12px] text-ink-mute mb-3">{info.sub}</div><p className="text-ink-soft">{info.about}</p></>
            : <><div className="label">Guarantees</div><ul className="space-y-3 text-ink-soft">
              <li><b className="text-ink">Model proposes, code decides, a person approves.</b></li>
              <li><b className="text-ink">Fail closed.</b> Any error ends in a person, never a pass.</li>
              <li><b className="text-ink">Evidence or it didn&apos;t happen.</b> A failure must quote the ad verbatim.</li>
              <li><b className="text-ink">Bounded.</b> One loop, two rewrites at most.</li></ul></>}
        </aside>
      </div>
    </>
  );
}
