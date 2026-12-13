"use client";
import { useEffect, useMemo, useState } from "react";
import { Background, BackgroundVariant, Controls, Handle, MarkerType, Position, ReactFlow, type Edge, type Node, type NodeProps } from "@xyflow/react";
import { Archive, Brain, BrainCircuit, Database, Eye, RefreshCw, Scale, ShieldCheck, Siren, UserCheck, type LucideIcon } from "lucide-react";

export type Kind = "code" | "model" | "human" | "loop";
type Info = { label: string; sub: string; kind: Kind; x: number; y: number; about: string; icon: LucideIcon };

export const NODE_INFO: Record<string, Info> = {
  load_context: { label: "Load context", sub: "Rulebook + approved claims", kind: "code", x: 0, y: 140, icon: Database, about: "Loads the active rulebook version and the approved-claims catalog. Pure I/O, no model." },
  deterministic_checks: { label: "Code checks", sub: "Hard rules H1–H8", kind: "code", x: 235, y: 140, icon: ShieldCheck, about: "Pure functions enforce banned terms, lengths, discount rules, competitors and urgency. Evidence is always a verbatim quote. A model can never overrule these." },
  text_judge_fast: { label: "Tone judge", sub: "Fast model · soft rules", kind: "model", x: 470, y: 140, icon: Brain, about: "One structured call judges all soft rules and extracts claims. Code maps claims to the approved catalog and verifies every quote exists in the ad." },
  text_judge_strong: { label: "Re-judge", sub: "Strong model · only if unsure", kind: "model", x: 590, y: -10, icon: BrainCircuit, about: "Runs only for rules the fast model was unsure about (confidence under 75%). Keeps cost down." },
  vision_judge: { label: "Vision judge", sub: "Strong model · image rules", kind: "model", x: 705, y: 140, icon: Eye, about: "Checks logo, product visibility and on-image text coverage. Skipped when the ad has no image." },
  aggregate: { label: "Verdict", sub: "Decided by code", kind: "code", x: 940, y: 140, icon: Scale, about: "Code computes PASS, FAIL or UNSURE. No model gets a vote on the final verdict." },
  rewrite: { label: "Rewrite", sub: "Strong model · max 2 tries", kind: "loop", x: 940, y: 290, icon: RefreshCw, about: "Fixes failing copy using only approved claims. The result goes back through every check; a rewrite is never trusted." },
  human_approval: { label: "Human approval", sub: "A person decides", kind: "human", x: 1175, y: 40, icon: UserCheck, about: "The run pauses (checkpointed in Postgres) until a reviewer approves or rejects. Nothing is auto-approved." },
  escalate_to_human: { label: "Escalate", sub: "Fail closed", kind: "human", x: 1175, y: 240, icon: Siren, about: "Unsure verdicts, visual failures, two failed rewrites and any error end here. Fail closed, never pass." },
  finalize: { label: "Finalize", sub: "Audit log + metrics", kind: "code", x: 1410, y: 140, icon: Archive, about: "Writes the final status, cost, latency and the append-only audit trail." },
};

// [source, target, label, sourceHandle, targetHandle]
const EDGES: [string, string, string | undefined, string, string][] = [
  ["load_context", "deterministic_checks", undefined, "sr", "tl"],
  ["deterministic_checks", "text_judge_fast", undefined, "sr", "tl"],
  ["text_judge_fast", "text_judge_strong", "unsure", "ts", "tl"],
  ["text_judge_fast", "vision_judge", undefined, "sr", "tl"],
  ["text_judge_strong", "vision_judge", undefined, "sr", "tt"],
  ["vision_judge", "aggregate", undefined, "sr", "tl"],
  ["aggregate", "human_approval", "PASS", "sr", "tl"],
  ["aggregate", "escalate_to_human", "needs a person", "sr", "tl"],
  ["aggregate", "rewrite", "text FAIL", "bs", "tt"],
  ["rewrite", "deterministic_checks", "re-check", "sl", "bt"],
  ["human_approval", "finalize", undefined, "sr", "tl"],
  ["escalate_to_human", "finalize", undefined, "sr", "bt"],
];

const KIND: Record<Kind, { chip: string; tag: string }> = {
  code: { chip: "#5B6BC0", tag: "CODE" }, model: { chip: "#C79344", tag: "MODEL" }, human: { chip: "#3FA7A0", tag: "PERSON" }, loop: { chip: "#D46A5E", tag: "LOOP" },
};
type Status = "idle" | "active" | "done" | "error";
const HANDLE = { background: "transparent", width: 6, height: 6, border: "none", opacity: 0 } as const;

function Step({ data }: NodeProps<Node<{ id: string; status: Status; selected?: boolean; count?: number }>>) {
  const info = NODE_INFO[data.id]; const k = KIND[info.kind]; const st = data.status; const Icon = info.icon;
  const ring = st === "active" ? "border-[#E0BE70] node-active" : st === "done" ? "border-[#2FBF8A]/60" : st === "error" ? "border-[#FF6B5E]" : "border-[#343A63]";
  const led = st === "active" ? "#E0BE70" : st === "done" ? "#2FBF8A" : st === "error" ? "#FF6B5E" : "#4A5180";
  return (
    <div className={`w-[190px] rounded-xl border bg-gradient-to-b from-[#252A4D] to-[#1D2142] px-3.5 py-3 transition-all duration-300 ${ring} ${data.selected ? "ring-2 ring-white/70" : ""}`}>
      <Handle id="tl" type="target" position={Position.Left} style={HANDLE} />
      <Handle id="tt" type="target" position={Position.Top} style={HANDLE} />
      <Handle id="bt" type="target" position={Position.Bottom} style={HANDLE} />
      <Handle id="sr" type="source" position={Position.Right} style={HANDLE} />
      <Handle id="sl" type="source" position={Position.Left} style={{ ...HANDLE, top: "75%" }} />
      <Handle id="ts" type="source" position={Position.Top} style={{ ...HANDLE, left: "30%" }} />
      <Handle id="bs" type="source" position={Position.Bottom} style={{ ...HANDLE, left: "50%" }} />
      <div className="flex items-start gap-3">
        <span className="w-9 h-9 rounded-lg grid place-items-center shrink-0" style={{ background: `${k.chip}33`, color: k.chip === "#5B6BC0" ? "#A9B4F5" : k.chip }}><Icon size={18} strokeWidth={2} /></span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[9.5px] font-bold tracking-[.14em] text-[#8D95C4]">{k.tag}</span>
            <span className="flex items-center gap-1.5 text-[10.5px] font-semibold" style={{ color: led }}>
              {st === "done" && data.count && data.count > 1 ? `×${data.count}` : st === "idle" ? "" : st === "active" ? "running" : st === "error" ? "error" : "done"}
              <i className="w-2 h-2 rounded-full" style={{ background: led, boxShadow: st === "idle" ? "none" : `0 0 8px ${led}` }} />
            </span>
          </div>
          <div className="font-extrabold text-[14.5px] leading-tight text-white mt-0.5">{info.label}</div>
          <div className="text-[11.5px] text-[#9AA1CC] leading-snug">{info.sub}</div>
        </div>
      </div>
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

export default function PipelineGraph({ steps, running, height = 380, selectable, onSelect, errorNode }: {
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
    if (finished && id === "human_approval" && id === shown[shown.length - 1]) status = "active";
    if (errorNode === id) status = "error";
    return { id, type: "step", position: { x: NODE_INFO[id].x, y: NODE_INFO[id].y }, data: { id, status, selected: sel === id, count: visits }, draggable: true };
  }), [shown, activeNode, finished, sel, errorNode]);

  const edges: Edge[] = useMemo(() => EDGES.map(([s, t, label, sh, th], i) => {
    let used = false, live = false;
    for (let j = 1; j < shown.length; j++) if (shown[j - 1] === s && shown[j] === t) { used = true; if (j === shown.length - 1 && activeNode) live = true; }
    const col = live ? "#E0BE70" : used ? "#2FBF8A" : "#4A5180";
    return { id: `e${i}`, source: s, target: t, sourceHandle: sh, targetHandle: th, label, className: live ? "flow-active" : "", type: "smoothstep",
      style: { stroke: col, strokeWidth: used || live ? 2.6 : 1.8, filter: used || live ? `drop-shadow(0 0 4px ${col})` : undefined },
      labelStyle: { fontSize: 10.5, fontWeight: 700, fill: used ? "#BFF2DD" : "#B6BCE0" }, labelBgPadding: [7, 4], labelBgBorderRadius: 6,
      labelBgStyle: { fill: "#262B52", stroke: "#3A4170", strokeWidth: 1 },
      markerEnd: { type: MarkerType.ArrowClosed, color: col, width: 14, height: 14 } } as Edge;
  }), [shown, activeNode]);

  return (
    <div className="rounded-xl overflow-hidden border border-[#2A2F55]" style={{ height, background: "radial-gradient(900px 400px at 50% 0%, #232859 0%, #161A33 70%)" }}>
      <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} fitView fitViewOptions={{ padding: 0.06 }} minZoom={0.3} maxZoom={1.4}
        nodesConnectable={false} proOptions={{ hideAttribution: true }}
        onNodeClick={selectable ? (_, n) => { setSel(n.id); onSelect?.(n.id); } : undefined} onPaneClick={() => { setSel(null); onSelect?.(null); }}>
        <Background variant={BackgroundVariant.Dots} gap={22} size={1.3} color="#2D3363" />
        <Controls showInteractive={false} className="!shadow-none [&>button]:!bg-[#252A4D] [&>button]:!border-[#343A63] [&>button]:!fill-[#C9CEF0]" />
      </ReactFlow>
    </div>
  );
}
