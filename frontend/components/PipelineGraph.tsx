"use client";
import { useEffect, useMemo, useState } from "react";
import { Background, BackgroundVariant, Controls, Handle, MarkerType, Position, ReactFlow, type Edge, type Node, type NodeProps } from "@xyflow/react";

export type Kind = "code" | "model" | "human" | "loop";
export const NODE_INFO: Record<string, { label: string; sub: string; kind: Kind; x: number; y: number; about: string }> = {
  load_context: { label: "Load context", sub: "rulebook + claims", kind: "code", x: 0, y: 60, about: "Loads the active rulebook version and the approved-claims catalog. Pure I/O, no model." },
  deterministic_checks: { label: "Code checks", sub: "hard rules H1–H8", kind: "code", x: 215, y: 60, about: "Pure functions enforce banned terms, lengths, discount rules, competitors and urgency. Evidence is always a verbatim quote. A model can never overrule these." },
  text_judge_fast: { label: "Tone judge", sub: "fast model", kind: "model", x: 430, y: 60, about: "One structured call judges all soft rules and extracts claims. Code maps claims to the approved catalog and verifies every quote is in the ad." },
  text_judge_strong: { label: "Re-judge", sub: "strong model · only if unsure", kind: "model", x: 540, y: 200, about: "Runs only for rules the fast model was unsure about (confidence < 75%). Keeps cost down." },
  vision_judge: { label: "Vision judge", sub: "strong model · image rules", kind: "model", x: 645, y: 60, about: "Checks logo, product visibility and on-image text coverage. Skipped when the ad has no image." },
  aggregate: { label: "Verdict", sub: "decided by code", kind: "code", x: 860, y: 60, about: "Code computes PASS / FAIL / UNSURE. No model gets a vote on the final verdict." },
  rewrite: { label: "Rewrite", sub: "strong model · max 2×", kind: "loop", x: 860, y: 200, about: "Fixes failing copy using only approved claims. The result goes back through every check; a rewrite is never trusted." },
  human_approval: { label: "Human approval", sub: "person decides", kind: "human", x: 1075, y: -20, about: "The run pauses (checkpointed in Postgres) until a reviewer approves or rejects. Nothing is auto-approved." },
  escalate_to_human: { label: "Escalate", sub: "fail closed", kind: "human", x: 1075, y: 140, about: "Unsure verdicts, visual failures, two failed rewrites and any error end here. Fail closed, never pass." },
  finalize: { label: "Finalize", sub: "audit log + metrics", kind: "code", x: 1290, y: 60, about: "Writes the final status, cost, latency and the append-only audit trail." },
};
const EDGES: [string, string, string?][] = [
  ["load_context", "deterministic_checks"], ["deterministic_checks", "text_judge_fast"], ["text_judge_fast", "text_judge_strong", "unsure"],
  ["text_judge_fast", "vision_judge"], ["text_judge_strong", "vision_judge"], ["vision_judge", "aggregate"],
  ["aggregate", "human_approval", "PASS"], ["aggregate", "rewrite", "text FAIL"], ["rewrite", "deterministic_checks", "re-check"],
  ["aggregate", "escalate_to_human", "UNSURE · visual FAIL · error"], ["human_approval", "finalize"], ["escalate_to_human", "finalize"],
];
const KIND_STYLE: Record<Kind, { bar: string; tag: string }> = {
  code: { bar: "#2B2F44", tag: "CODE" }, model: { bar: "#C79344", tag: "MODEL" }, human: { bar: "#3E5A70", tag: "PERSON" }, loop: { bar: "#A82E27", tag: "LOOP" },
};
type Status = "idle" | "active" | "done" | "error";

function Step({ data }: NodeProps<Node<{ id: string; status: Status; selected?: boolean; count?: number }>>) {
  const info = NODE_INFO[data.id]; const k = KIND_STYLE[info.kind]; const st = data.status;
  return (
    <div className={`w-[176px] bg-white rounded-lg border-2 overflow-hidden transition-all duration-300 ${st === "active" ? "node-active border-gold shadow-pop" : st === "done" ? "border-ok/70" : st === "error" ? "border-bad" : "border-sand-300"} ${st === "idle" ? "opacity-70" : ""} ${data.selected ? "ring-2 ring-ink-nav" : ""}`}>
      <Handle type="target" position={Position.Left} style={{ background: "#2B2F44", width: 8, height: 8 }} />
      <div className="h-1.5" style={{ background: k.bar }} />
      <div className="px-3 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-bold tracking-[.12em] text-ink-mute">{k.tag}</span>
          <span className="text-[11px] font-semibold">{st === "done" ? <span className="text-ok">✓ done{data.count && data.count > 1 ? ` ×${data.count}` : ""}</span> : st === "active" ? <span className="text-cloud-700">● running</span> : st === "error" ? <span className="text-bad">✕ error</span> : <span className="text-ink-mute/60">idle</span>}</span>
        </div>
        <div className="font-extrabold text-[15px] leading-tight mt-1">{info.label}</div>
        <div className="text-[12px] text-ink-mute">{info.sub}</div>
      </div>
      <Handle type="source" position={Position.Right} style={{ background: "#2B2F44", width: 8, height: 8 }} />
    </div>
  );
}
const nodeTypes = { step: Step };

/** Convert a backend trace into the ordered list of graph nodes the run touched. */
export function stepsFromReview(r: any): string[] {
  const t: string[] = (r?.detail?.trace ?? []).filter((x: string) => x !== "decision");
  const out = t.map((x) => x.replace(":ERROR", ""));
  const last = r?.status;
  const failedClosed = t.some((x) => x.endsWith(":ERROR"));
  const human = last === "AWAITING_APPROVAL" || ((last === "APPROVED" || last === "REJECTED") && r.verdict === "PASS" && !failedClosed);
  if (r) out.push(human ? "human_approval" : "escalate_to_human");
  if (last === "APPROVED" || last === "REJECTED" || last === "NEEDS_HUMAN") out.push("finalize");
  return out;
}

export default function PipelineGraph({ steps, running, height = 340, selectable, onSelect, errorNode }: {
  steps?: string[]; running?: boolean; height?: number; selectable?: boolean; onSelect?: (id: string | null) => void; errorNode?: string;
}) {
  const [cursor, setCursor] = useState(0); const [sel, setSel] = useState<string | null>(null);
  const BUSY = ["load_context", "deterministic_checks", "text_judge_fast", "vision_judge", "aggregate"];
  const seq = running ? BUSY : steps ?? [];
  useEffect(() => { setCursor(0); }, [steps, running]);
  useEffect(() => {
    if (!seq.length) return;
    const limit = running ? seq.length - 1 : seq.length;
    if (cursor >= limit) return;
    const id = setTimeout(() => setCursor((c) => c + 1), running ? 1100 : 420);
    return () => clearTimeout(id);
  }, [cursor, seq, running]);
  const shown = seq.slice(0, Math.min(cursor + 1, seq.length));
  const activeNode = seq.length && (running || cursor < seq.length - 1) ? shown[shown.length - 1] : null;
  const finished = !running && seq.length > 0 && cursor >= seq.length - 1;

  const nodes: Node[] = useMemo(() => Object.keys(NODE_INFO).map((id) => {
    const visits = shown.filter((s) => s === id).length;
    let status: Status = visits ? "done" : "idle";
    if (activeNode === id) status = "active";
    if (finished && (id === "human_approval") && id === shown[shown.length - 1]) status = "active"; // waiting on a person
    if (errorNode === id) status = "error";
    return { id, type: "step", position: { x: NODE_INFO[id].x, y: NODE_INFO[id].y }, data: { id, status, selected: sel === id, count: visits }, draggable: true };
  }), [shown, activeNode, finished, sel, errorNode]);

  const edges: Edge[] = useMemo(() => EDGES.map(([s, t, label], i) => {
    let used = false, live = false;
    for (let j = 1; j < shown.length; j++) if (shown[j - 1] === s && shown[j] === t) { used = true; if (j === shown.length - 1 && activeNode) live = true; }
    return { id: `e${i}`, source: s, target: t, label, animated: false, className: live ? "flow-active" : "",
      style: { stroke: live ? "#C79344" : used ? "#17704F" : "#B5B1A6", strokeWidth: used || live ? 2.6 : 1.6, strokeDasharray: label && !used ? "5 5" : undefined },
      labelStyle: { fontSize: 10.5, fontWeight: 600, fill: "#454A63" }, labelBgStyle: { fill: "#F4F2EE" },
      markerEnd: { type: MarkerType.ArrowClosed, color: used ? "#17704F" : "#B5B1A6", width: 16, height: 16 }, type: "smoothstep" } as Edge;
  }), [shown, activeNode]);

  return (
    <div className="rounded-lg border border-sand-300 bg-white overflow-hidden" style={{ height }}>
      <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} fitView fitViewOptions={{ padding: 0.04 }} minZoom={0.3} maxZoom={1.4}
        nodesConnectable={false} proOptions={{ hideAttribution: true }}
        onNodeClick={selectable ? (_, n) => { setSel(n.id); onSelect?.(n.id); } : undefined} onPaneClick={() => { setSel(null); onSelect?.(null); }}>
        <Background variant={BackgroundVariant.Dots} gap={18} size={1.4} color="#D8D4CA" />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  );
}
