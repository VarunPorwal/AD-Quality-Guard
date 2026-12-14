"use client";
import { useEffect, useState } from "react";
import { Check, Copy, Download } from "lucide-react";
import { api } from "@/lib/api";
import { Empty, Err, PageHeader } from "@/components/Shell";

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const who = (a: string) => ({ creative_lead: "Creative lead", reviewer: "Reviewer" } as Record<string, string>)[a] ?? a;

function csv(rows: any[]) {
  const q = (v: any) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const head = ["Headline", "Primary text", "Call to action", "Approved by", "Approved at", "Rules version", "Review ID"];
  const body = rows.map((r) => [r.headline, r.primary_text, r.cta, who(r.approved_by), r.approved_at, r.rulebook_version, r.id].map(q).join(","));
  return [head.map(q).join(","), ...body].join("\n");
}

export default function Approved() {
  const [rows, setRows] = useState<any[] | null>(null); const [err, setErr] = useState(""); const [copied, setCopied] = useState("");
  useEffect(() => { api("/approved").then(setRows).catch((e) => setErr(e.message)); }, []);
  const copy = async (r: any) => {
    await navigator.clipboard.writeText(`${r.headline}\n${r.primary_text}\n${r.cta}`);
    setCopied(r.id); setTimeout(() => setCopied(""), 1500);
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob([csv(rows ?? [])], { type: "text/csv" }));
    const a = document.createElement("a"); a.href = url; a.download = "approved-ads.csv"; a.click(); URL.revokeObjectURL(url);
  };
  return (
    <>
      <PageHeader eyebrow="Approved ads" title="Ready to publish"
        sub="Every ad a person approved, with the exact copy that passed the checks. Copy it into your ad platform, or download them all."
        action={rows && rows.length > 0 ? <button className="btn" onClick={download}><Download size={16} />Download CSV</button> : undefined} />
      <Err e={err} />
      {rows === null ? <div className="skeleton h-64" /> : rows.length === 0 ? <Empty title="No approved ads yet" sub="Approve an ad after checking it, or from Waiting for you, and it will appear here." /> : (
        <div className="card !p-0 overflow-hidden">
          <div className="grid grid-cols-[1fr_180px_150px] gap-4 px-6 py-3 border-b border-sand-200 text-[13px] font-semibold text-ink-mute">
            <span>Ad copy</span><span>Approved</span><span />
          </div>
          <ul>{rows.map((r) => (
            <li key={r.id} className="grid grid-cols-[1fr_180px_150px] gap-4 px-6 py-4 border-b last:border-b-0 border-sand-200 items-start">
              <div className="min-w-0">
                <div className="font-semibold text-[16px]">{r.headline}</div>
                <p className="text-ink-soft text-[14.5px] mt-0.5">{r.primary_text}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="inline-block rounded-full bg-ink text-sand-50 text-[12px] px-3 py-0.5">{r.cta}</span>
                  {r.attempts > 0 && <span className="pill border border-sand-200 text-accent !py-0">Includes suggested fix</span>}
                  {r.has_image && <span className="pill border border-sand-200 text-ink-soft !py-0">With image</span>}
                </div>
              </div>
              <div className="text-[13.5px] text-ink-soft">
                <div className="flex items-center gap-1.5"><i className="w-2 h-2 rounded-full bg-ok" />{who(r.approved_by)}</div>
                <div className="text-ink-mute mt-0.5">{when(r.approved_at)}</div>
                <div className="text-ink-mute">Rules v{r.rulebook_version}</div>
              </div>
              <div className="flex justify-end">
                <button className="btn-ghost !px-3 !py-2 !text-[14px]" onClick={() => copy(r)}>
                  {copied === r.id ? <><Check size={15} />Copied</> : <><Copy size={15} />Copy text</>}</button>
              </div>
            </li>))}</ul>
        </div>)}
    </>
  );
}
