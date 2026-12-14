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

/** POST a form to an endpoint that answers with one JSON object per line, calling onEvent for each as it arrives.
 *  Returns false (without consuming anything) if the endpoint does not exist on this API version. */
export async function apiStream(path: string, form: FormData, onEvent: (e: any) => void): Promise<boolean> {
  const r = await fetch(API + path, { method: "POST", headers: { Authorization: `Bearer ${await token()}` }, body: form });
  if (r.status === 404 || r.status === 405) return false;
  if (!r.ok || !r.body) {
    const body = await r.json().catch(() => ({}));
    throw new Error(typeof body.detail === "string" ? body.detail : `Request failed (${r.status})`);
  }
  const reader = r.body.getReader(); const dec = new TextDecoder(); let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (value) buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf("\n")) >= 0) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (line) onEvent(JSON.parse(line)); }
    if (done) break;
  }
  if (buf.trim()) onEvent(JSON.parse(buf));
  return true;
}
