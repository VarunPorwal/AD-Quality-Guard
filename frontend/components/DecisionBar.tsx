"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, getRole } from "@/lib/api";

/** Approve / send back right under a result, for people allowed to decide. */
export default function DecisionBar({ r, onDone }: { r: any; onDone?: (status: string) => void }) {
  const [role, setRole] = useState("viewer"); const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null); const [err, setErr] = useState("");
  useEffect(() => setRole(getRole()), []);
  const last = r.results.filter((x: any) => x.attempt === r.attempts);
  const breaks = last.some((x: any) => x.verdict === "fail");
  const open = ["AWAITING_APPROVAL", "NEEDS_HUMAN"].includes(r.status);
  const act = async (action: string) => {
    setBusy(true); setErr("");
    try {
      const d = await api(`/reviews/${r.id}/decision`, { json: { action, reason: action === "REJECT" ? "sent back after check" : undefined }, idem: true });
      setDone(d.status); onDone?.(d.status);
    } catch (e: any) { setErr(e.message); }
    setBusy(false);
  };
  if (done === "APPROVED") return <p className="text-[14.5px] text-ok font-medium">Approved. It is now in <Link href="/approved" className="link">Approved ads</Link>, ready to publish.</p>;
  if (done === "REJECTED") return <p className="text-[14.5px] text-ink-soft">Sent back. Edit the ad and check it again.</p>;
  if (!open) return <p className="text-[14.5px] text-ink-mute">This ad was already {r.status === "APPROVED" ? "approved" : "decided"}.</p>;
  if (role === "viewer") return <p className="text-[14.5px] text-ink-mute">A reviewer or the creative lead can approve this ad in <Link href="/queue" className="link">Waiting for you</Link>.</p>;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button className="btn !px-6" disabled={busy || breaks || r.verdict !== "PASS"} onClick={() => act("APPROVE")}
        title={breaks ? "This ad still breaks a rule, so it can only be sent back" : ""}>{r.attempts > 0 ? "Approve with suggested fix" : "Approve"}</button>
      <button className="btn-ghost" disabled={busy} onClick={() => act("REJECT")}>Send back</button>
      <span className="text-[13.5px] text-ink-mute">
        {breaks ? "Still breaks a rule, so it can't be approved." : r.verdict !== "PASS" ? "Needs a person's judgement: open it in Waiting for you to decide." : r.attempts > 0 ? "You approve the fixed version shown above." : "Or leave it in Waiting for you to decide later."}
      </span>
      {err && <span className="text-bad text-[13.5px] w-full">{err}</span>}
    </div>
  );
}
