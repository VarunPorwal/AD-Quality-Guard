export const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export function getRole(): string {
  return typeof window === "undefined" ? "creative_lead" : localStorage.getItem("role") || "creative_lead";
}

async function token(): Promise<string> {
  const role = getRole();
  const cached = sessionStorage.getItem("tok:" + role);
  if (cached) return cached;
  const r = await fetch(`${API}/auth/token`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role }) });
  const t = (await r.json()).token;
  sessionStorage.setItem("tok:" + role, t);
  return t;
}

export async function api<T = any>(path: string, opts: { method?: string; json?: any; form?: FormData; idem?: boolean } = {}): Promise<T> {
  const headers: Record<string, string> = { Authorization: `Bearer ${await token()}` };
  if (opts.json) headers["Content-Type"] = "application/json";
  if (opts.idem) headers["Idempotency-Key"] = crypto.randomUUID();
  const r = await fetch(API + path, { method: opts.method || (opts.json || opts.form ? "POST" : "GET"), headers, body: opts.form || (opts.json ? JSON.stringify(opts.json) : undefined) });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail ?? body));
  return body;
}
