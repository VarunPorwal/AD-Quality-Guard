"use client";
import { useEffect, useState } from "react";
import { api } from "./api";

let cache: Record<string, string> | null = null;

/** Rule id -> plain-language name (e.g. H1 -> "No medical or health claims"). */
export function useRuleNames(): (id: string) => string {
  const [names, setNames] = useState<Record<string, string>>(cache ?? {});
  useEffect(() => {
    if (cache) return;
    api("/rulebooks").then((vs: any[]) => api(`/rulebooks/${(vs.find((x) => x.status === "ACTIVE") ?? vs[0]).version}`))
      .then((rb: any) => { cache = Object.fromEntries(rb.rules.map((x: any) => [x.id, x.title])); setNames(cache); }).catch(() => {});
  }, []);
  return (id: string) => names[id] || id;
}
