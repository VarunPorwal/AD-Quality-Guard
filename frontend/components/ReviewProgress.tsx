"use client";
import { Check, FileText, Image as ImageIcon, Loader2, MessageSquareText, PenLine, Scale, ShieldCheck, X } from "lucide-react";

/** Live run of one ad check, drawn like a workflow canvas. Built only from the step events the API streams. */
type K = "input" | "rules" | "tone" | "image" | "decision" | "fix";
type Status = "idle" | "running" | "done" | "skipped" | "error";
type Node = { status: Status; ms?: number; checked?: number; issues?: number; unsure?: number };
export type Progress = {
  hasImage: boolean; nodes: Record<K, Node>; fixes: number; second: boolean; error: boolean;
  finished: boolean; ms: number; prev: number; outcome: "ready" | "fix" | "person" | null;
};

const idle = (): Record<K, Node> => ({ input: { status: "running" }, rules: { status: "idle" }, tone: { status: "idle" }, image: { status: "idle" }, decision: { status: "idle" }, fix: { status: "idle" } });
export const startProgress = (hasImage: boolean): Progress =>
  ({ hasImage, nodes: idle(), fixes: 0, second: false, error: false, finished: false, ms: 0, prev: 0, outcome: null });

const NODE_OF: Record<string, K> = { load_context: "input", deterministic_checks: "rules", text_judge_fast: "tone", text_judge_strong: "tone", vision_judge: "image", aggregate: "decision", rewrite: "fix" };

function outcomeOf(r: any): Progress["outcome"] {
  const last = (r?.results ?? []).filter((x: any) => x.attempt === r.attempts);
  if (last.some((x: any) => x.verdict === "fail")) return "fix";
  if (r?.status === "NEEDS_HUMAN" || (r?.detail?.errors?.length ?? 0) > 0 || last.length === 0) return "person";
  return "ready";
}

/** Fold one streamed event into the run state. */
export function applyEvent(p: Progress, e: any): Progress {
  const n = { ...p, nodes: { ...p.nodes } as Record<K, Node> };
  const set = (k: K, v: Node) => { n.nodes[k] = { ...n.nodes[k], ...v }; };
  const after = (k: K) => {                      // start whichever node runs next
    const order: K[] = ["rules", "tone", "image", "decision"];
    for (const x of order.slice(order.indexOf(k) + 1)) {
      if (x === "image" && !n.hasImage) { set("image", { status: "skipped" }); continue; }
      set(x, { status: "running" }); return;
    }
  };
  if (e.started) { n.hasImage = !!e.has_image; return n; }
  if (e.done) {
    n.finished = true; n.outcome = outcomeOf(e.review); n.ms = e.review?.latency_ms ?? p.ms;
    (Object.keys(n.nodes) as K[]).forEach((k) => { if (n.nodes[k].status === "running") set(k, { status: k === "fix" ? "idle" : "done" }); });
    return n;
  }
  if (!e.step) return p;
  const k = NODE_OF[e.step]; const dur = (e.ms ?? p.prev) - p.prev; n.prev = e.ms ?? p.prev; n.ms = n.prev;
  if (!k) return n;
  if (e.error) { n.error = true; set(k, { status: "error", ms: dur }); return n; }
  const counts = e.checked != null ? { checked: e.checked, issues: e.issues, unsure: e.unsure } : {};
  if (k === "fix") {                              // a fix was written: the whole check runs again on it
    n.fixes = p.fixes + 1; set("fix", { status: "done", ms: dur });
    (["rules", "tone", "image", "decision"] as K[]).forEach((x) => set(x, { status: "idle", ms: undefined, checked: undefined, issues: undefined, unsure: undefined }));
    set("rules", { status: "running" }); return n;
  }
  if (k === "tone" && e.step === "text_judge_strong") { n.second = true; set("tone", { status: "done", ms: (p.nodes.tone.ms ?? 0) + dur, ...counts }); after("tone"); return n; }
  set(k, { status: k === "image" && !n.hasImage ? "skipped" : "done", ms: dur, ...counts });
  if (k === "input") set("rules", { status: "running" });
  else if (k === "decision") {
    const found = (n.nodes.rules.issues ?? 0) + (n.nodes.tone.issues ?? 0);
    if (found > 0 && (n.nodes.image.issues ?? 0) === 0 && n.fixes < 2) set("fix", { status: "running" });
  } else after(k);
  return n;
}

const META: Record<K, { title: string; kind: string; color: string; Icon: any }> = {
  input: { title: "Ad received", kind: "Trigger", color: "#64748B", Icon: FileText },
  rules: { title: "Brand rules", kind: "Code", color: "#0F9488", Icon: ShieldCheck },
  tone: { title: "Tone and wording", kind: "AI · Flash", color: "#7C3AED", Icon: MessageSquareText },
  image: { title: "Image", kind: "AI · Vision", color: "#D97706", Icon: ImageIcon },
  decision: { title: "Decision", kind: "Code", color: "#2563EB", Icon: Scale },
  fix: { title: "Suggested fix", kind: "AI · Flash", color: "#DB2777", Icon: PenLine },
};
const OUTCOME = { ready: { c: "#059669", t: "Ready to approve" }, fix: { c: "#DC2626", t: "Breaks a rule" }, person: { c: "#D97706", t: "To a person" } };
const secs = (ms?: number) => (ms == null ? "" : ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`);

function NodeCard({ k, node, p }: { k: K; node: Node; p: Progress }) {
  const m = META[k];
  let color = m.color;
  if (k === "decision" && p.finished && p.outcome) color = OUTCOME[p.outcome].c;
  const s = node.status;
  const ring = s === "running" ? { boxShadow: `0 0 0 3px ${color}33, 0 6px 18px -8px ${color}` , borderColor: color }
    : s === "done" ? { borderColor: `${color}66` } : s === "error" ? { borderColor: "#DC2626" } : {};
  let detail: React.ReactNode = null;
  if (s === "running") detail = <span className="inline-flex items-center gap-1" style={{ color }}><Loader2 size={12} className="animate-spin" />Running</span>;
  else if (s === "skipped") detail = <span className="text-ink-mute">No image, skipped</span>;
  else if (s === "error") detail = <span className="text-bad">Couldn&apos;t finish</span>;
  else if (s === "done") {
    const n = node.checked;
    const found = k === "decision" ? (p.finished && p.outcome ? <span style={{ color }}>{OUTCOME[p.outcome].t}</span> : <span className="text-ink-mute">Decided</span>)
      : k === "fix" ? <span style={{ color }}>Fix {p.fixes} written</span>
      : k === "input" ? <span className="text-ink-mute">1 ad</span>
      : n == null ? null
      : node.issues ? <span className="text-bad">{node.issues} issue{node.issues > 1 ? "s" : ""}</span>
      : node.unsure ? <span className="text-warn">{node.unsure} unsure</span>
      : <span className="text-ok">{n} OK</span>;
    detail = <span className="flex items-center justify-center gap-1.5 flex-wrap">{found}<span className="text-ink-mute">· {secs(node.ms)}</span></span>;
  }
  return (
    <div className={`relative rounded-xl border-2 bg-sand-50 px-2 pt-3 pb-2.5 text-center transition-all duration-300 ${s === "idle" ? "border-sand-200 opacity-60" : s === "skipped" ? "border-dashed border-sand-300 opacity-60" : ""}`} style={ring}>
      {(s === "done" || s === "error") && (
        <span className="absolute -top-2 -right-2 w-5 h-5 rounded-full grid place-items-center text-white" style={{ background: s === "error" ? "#DC2626" : "#059669" }}>
          {s === "error" ? <X size={12} strokeWidth={3} /> : <Check size={12} strokeWidth={3} />}
        </span>)}
      <span className="mx-auto w-9 h-9 rounded-lg grid place-items-center" style={{ background: `${color}1A`, color }}><m.Icon size={18} strokeWidth={2} /></span>
      <div className="mt-1.5 text-[12.5px] font-semibold leading-tight text-ink">{m.title}</div>
      <div className="text-[10.5px] uppercase tracking-[.08em] text-ink-mute mt-0.5">{k === "tone" && p.second ? "AI · 2nd opinion" : m.kind}</div>
      <div className="mt-1.5 text-[11.5px] min-h-[17px]">{detail}</div>
    </div>
  );
}

/** Connector between two nodes: grey when idle, flowing while the next node runs, solid once passed. */
function Edge({ from, to, p }: { from: K; to: K; p: Progress }) {
  const a = p.nodes[from].status, b = p.nodes[to].status;
  const live = (a === "done" || a === "skipped") && b === "running";
  const passed = (a === "done" || a === "skipped") && (b === "done" || b === "skipped" || b === "error");
  const c = META[from].color;
  return (
    <div className="relative self-center h-[3px] rounded-full overflow-hidden" style={{ background: passed ? c : "rgb(var(--sand-200))" }}>
      {live && <i className="absolute inset-0 flow-stripes" style={{ ["--c" as any]: META[to].color }} />}
    </div>
  );
}

function activity(p: Progress) {
  if (p.error) return "One step couldn't finish, so a person will make the call. Nothing is passed automatically.";
  const r = Object.entries(p.nodes).find(([, v]) => v.status === "running")?.[0] as K | undefined;
  const again = p.fixes > 0 ? " on the suggested fix" : "";
  return {
    input: "Loading your ad and the current rules…",
    rules: `Checking brand rules${again}: banned words, discounts, competitors and length…`,
    tone: p.second ? "The first check wasn't sure, so a second model is taking a look…" : `Checking tone, wording and claims${again}…`,
    image: "Checking the image: logo, product and text on the image…",
    decision: "Deciding the result…",
    fix: "Something breaks a rule, so we're writing the smallest fix that solves it…",
  }[r ?? "decision"];
}

export default function ReviewProgress({ p, elapsed }: { p: Progress; elapsed: number }) {
  const loop = p.fixes > 0 || p.nodes.fix.status === "running";
  const loopOn = p.nodes.fix.status === "running" || (p.fixes > 0 && p.nodes.rules.status === "running");
  return (
    <div className="card !p-0 overflow-hidden" aria-live="polite">
      <div className="flex items-center justify-between gap-3 px-5 py-3 border-b border-sand-200 text-[13.5px]">
        <span className="flex items-center gap-2 font-semibold">
          <span className="relative flex w-2.5 h-2.5">
            {!p.finished && <span className="absolute inline-flex h-full w-full rounded-full bg-ok opacity-60 animate-ping" />}
            <span className={`relative inline-flex w-2.5 h-2.5 rounded-full ${p.finished ? (p.error ? "bg-bad" : "bg-ink-mute") : "bg-ok"}`} />
          </span>
          {p.finished ? "Run finished" : "Live run"}
          {p.fixes > 0 && <span className="pill !py-0 border" style={{ color: META.fix.color, borderColor: `${META.fix.color}55` }}>{p.finished ? `${p.fixes + 1} runs · ${p.fixes} fix${p.fixes > 1 ? "es" : ""}` : `Run ${p.fixes + 1} · checking fix ${p.fixes}`}</span>}
        </span>
        <span className="tabular-nums text-ink-mute">{secs(p.finished ? p.ms : elapsed)}</span>
      </div>

      <div className="px-5 pt-5 pb-4 bg-[radial-gradient(rgb(var(--sand-300))_1px,transparent_1px)] [background-size:16px_16px]">
        <div className="grid items-center gap-0" style={{ gridTemplateColumns: "1fr 22px 1fr 22px 1fr 22px 1fr 22px 1fr" }}>
          <NodeCard k="input" node={p.nodes.input} p={p} /><Edge from="input" to="rules" p={p} />
          <NodeCard k="rules" node={p.nodes.rules} p={p} /><Edge from="rules" to="tone" p={p} />
          <NodeCard k="tone" node={p.nodes.tone} p={p} /><Edge from="tone" to="image" p={p} />
          <NodeCard k="image" node={p.nodes.image} p={p} /><Edge from="image" to="decision" p={p} />
          <NodeCard k="decision" node={p.nodes.decision} p={p} />
          {loop && (
            <div className="relative h-[140px]" style={{ gridColumn: "3 / 10" }}>
              {/* the fix loop: decision → suggested fix → back to brand rules */}
              <div className="absolute top-0 h-[64px]" style={{ left: "calc(12.5% - 10.5px)", right: "calc(12.5% - 10.5px)" }}>
                <svg className="w-full h-full overflow-visible" viewBox="0 0 100 64" preserveAspectRatio="none">
                  <path d="M100 0 V62 H0 V4" fill="none" stroke={loopOn ? META.fix.color : `${META.fix.color}66`} strokeWidth="2" vectorEffect="non-scaling-stroke" className={loopOn ? "flow-active" : ""} strokeDasharray={loopOn ? undefined : "5 4"} />
                </svg>
              </div>
              <span className="absolute top-[-2px] w-0 h-0 border-x-[5px] border-x-transparent border-b-[7px]" style={{ left: "calc(12.5% - 15.5px)", borderBottomColor: META.fix.color }} />
              <div className="absolute left-1/2 -translate-x-1/2 top-[14px] w-[calc(25%-16px)] min-w-[120px]"><NodeCard k="fix" node={p.nodes.fix} p={p} /></div>
            </div>)}
        </div>
      </div>

      <div className={`px-5 py-3 border-t border-sand-200 text-[14px] ${p.error ? "text-bad" : "text-ink-soft"}`}>
        {p.finished ? (p.error ? activity(p) : <>Finished in <b className="text-ink">{secs(p.ms)}</b>{p.fixes > 0 && <> · {p.fixes} suggested fix{p.fixes > 1 ? "es" : ""}, each re-checked by every rule</>}</>) : activity(p)}
      </div>
    </div>
  );
}
