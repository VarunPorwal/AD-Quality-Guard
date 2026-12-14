"use client";
import { Check, X } from "lucide-react";

/** Live progress of one ad check, built from the step events the API streams. */
export type Progress = { hasImage: boolean; done: string[]; fixes: number; second: boolean; error: string | null; finished: boolean; ms: number; lastStep: string | null };
export const startProgress = (hasImage: boolean): Progress => ({ hasImage, done: [], fixes: 0, second: false, error: null, finished: false, ms: 0, lastStep: null });

const STEPS: { key: string; label: string; nodes: string[] }[] = [
  { key: "read", label: "Reading your ad", nodes: ["load_context"] },
  { key: "rules", label: "Brand rules", nodes: ["deterministic_checks"] },
  { key: "tone", label: "Tone and wording", nodes: ["text_judge_fast", "text_judge_strong"] },
  { key: "image", label: "Image", nodes: ["vision_judge"] },
  { key: "result", label: "Result", nodes: ["aggregate"] },
];
const stepOf = (node: string) => STEPS.find((s) => s.nodes.includes(node))?.key;

/** Fold one streamed event into the progress state. */
export function applyEvent(p: Progress, e: any): Progress {
  if (e.started) return { ...p, hasImage: !!e.has_image };
  if (e.done) return { ...p, finished: true, ms: e.review?.latency_ms ?? p.ms };  // same time as the result card
  if (!e.step) return p;
  const n: Progress = { ...p, ms: e.ms ?? p.ms, lastStep: e.step };
  if (e.error) return { ...n, error: stepOf(e.step) ?? e.step };
  if (e.step === "rewrite") return { ...n, fixes: p.fixes + 1, done: ["read"] };            // the fix is re-checked from the start
  if (e.step === "text_judge_strong") n.second = true;
  const k = stepOf(e.step);
  if (k === "tone" && e.step === "text_judge_fast" && p.done.includes("tone")) return n;   // fast pass already counted
  if (k && !n.done.includes(k)) n.done = [...n.done, k];
  return n;
}

function activity(p: Progress, cur: string | undefined) {
  if (p.error) return "One check couldn't finish, so a person will make the call. Nothing is passed automatically.";
  const again = p.fixes > 0;
  switch (cur) {
    case "read": return "Reading your ad and loading the current rules…";
    case "rules": return again ? `Re-checking the suggested fix against every brand rule (fix ${p.fixes} of 2)…` : "Checking brand rules: banned words, approved claims, discounts and length…";
    case "tone": return p.second ? "Getting a second opinion on tone, since the first check wasn't sure…" : "Checking tone and wording…";
    case "image": return "Checking the image: logo, product and text on the image…";
    case "result": return again ? "Checking whether the suggested fix passes…" : "Deciding the result…";
    default: return p.finished ? "" : "Something needs changing, so we're writing a suggested fix…";
  }
}

export default function ReviewProgress({ p, elapsed }: { p: Progress; elapsed: number }) {
  const skipped = (k: string) => k === "image" && !p.hasImage;
  const cur = p.finished ? undefined : STEPS.find((s) => !p.done.includes(s.key) && !skipped(s.key))?.key;
  const curIdx = cur ? STEPS.findIndex((s) => s.key === cur) : p.finished ? STEPS.length : STEPS.length - 1;
  const secs = (p.finished ? p.ms : elapsed) / 1000;
  return (
    <div className="card !p-0 overflow-hidden" aria-live="polite">
      <ol className="grid grid-cols-5 px-5 pt-5">
        {STEPS.map((s, i) => {
          const skip = skipped(s.key), done = !skip && (p.done.includes(s.key) || (p.finished && !p.error)), on = cur === s.key, err = p.error === s.key;
          return (
            <li key={s.key} className="relative flex flex-col items-center text-center">
              {i > 0 && <span className={`absolute top-[13px] right-1/2 w-full h-[2px] -z-0 ${i <= curIdx ? "bg-accent" : "bg-sand-200"}`} />}
              <span className={`relative z-10 w-7 h-7 rounded-full grid place-items-center text-[12px] font-bold border-2 transition
                ${err ? "bg-bad border-bad text-white" : done ? "bg-accent border-accent text-white" : on ? "bg-sand-50 border-accent text-accent animate-pulse" : skip ? "bg-sand-50 border-dashed border-sand-300 text-ink-mute" : "bg-sand-50 border-sand-300 text-ink-mute"}`}>
                {err ? <X size={14} strokeWidth={3} /> : done ? <Check size={14} strokeWidth={3} /> : i + 1}
              </span>
              <span className={`mt-2 text-[13px] leading-tight ${on ? "font-semibold text-ink" : done ? "text-ink-soft" : "text-ink-mute"}`}>{s.label}</span>
              {skip && <span className="text-[11.5px] text-ink-mute">No image</span>}
              {s.key === "tone" && p.second && <span className="text-[11.5px] text-accent">Second opinion</span>}
            </li>);
        })}
      </ol>
      <div className="mt-4 px-5 py-3 border-t border-sand-200 flex items-center justify-between gap-4 text-[14px]">
        <span className={p.error ? "text-bad" : "text-ink-soft"}>
          {!p.finished && p.fixes > 0 && !p.error && <span className="pill border border-accent/30 text-accent mr-2 !py-0">Fix {p.fixes} of 2</span>}
          {p.finished ? <>Checked in <b className="text-ink">{secs.toFixed(1)} s</b>{p.fixes > 0 && <> · <b className="text-ink">{p.fixes}</b> suggested fix{p.fixes > 1 ? "es" : ""}, each re-checked from the start</>}</> : activity(p, cur)}
        </span>
        {!p.finished && <span className="tabular-nums text-ink-mute shrink-0">{secs.toFixed(1)} s</span>}
      </div>
    </div>
  );
}
