"use client";
import { useEffect, useState } from "react";
import { FileSpreadsheet, Globe, MessageSquare, RefreshCw } from "lucide-react";
import { api } from "@/lib/api";

type Status = {
  slack: { connected: boolean; channel: string | null };
  sheets: { connected: boolean; last_sync: string | null; error: string | null; url: string | null };
};

function Dot({ on }: { on: boolean }) {
  return (
    <span className={`pill whitespace-nowrap shrink-0 border border-sand-200 bg-sand-50 ${on ? "text-ok" : "text-ink-mute"}`}>
      <span className={`w-2 h-2 rounded-full ${on ? "bg-ok" : "bg-ink-mute"}`} />{on ? "Connected" : "Not connected"}
    </span>
  );
}

/** Where ads come in and where decisions happen: the website, Slack and a Google Sheet, all feeding one agent. */
export default function ConnectedApps() {
  const [s, setS] = useState<Status | null>(null);
  const [msg, setMsg] = useState("");

  const load = () => api("/integrations/status").then(setS).catch(() => {});
  useEffect(() => { load(); }, []);

  async function syncNow() {
    setMsg("Checking the sheet for new rows…");
    try { await api("/integrations/sheets/sync", { method: "POST" }); setMsg("Started. New rows are checked and posted to Slack in a few seconds."); setTimeout(load, 8000); }
    catch (e: any) { setMsg(e.message); }
  }

  if (!s) return null;
  const apps = [
    { icon: Globe, color: "#64748B", name: "Website", on: true, how: "Check an ad here and watch every step run live.", extra: null },
    { icon: MessageSquare, color: "#7C3AED", name: "Slack", on: s.slack.connected,
      how: s.slack.connected ? "Type /checkad in Slack. Every result is posted to the review channel with Approve and Send back buttons." : "Add the Slack keys in the API settings to post results and approve from Slack.",
      extra: null },
    { icon: FileSpreadsheet, color: "#0F9488", name: "Google Sheets", on: s.sheets.connected,
      how: s.sheets.connected ? "Add a row to the Ad drafts tab. It is checked automatically, results are written back, and approved ads go to Ready to publish." : "Add the sheet ID and service account key in the API settings.",
      extra: s.sheets.connected ? (
        <div className="mt-4 flex flex-wrap items-center gap-3 text-[14px]">
          {s.sheets.url && <a href={s.sheets.url} target="_blank" rel="noreferrer" className="link">Open the sheet</a>}
          <button onClick={syncNow} className="btn-ghost !py-1.5 !px-3 !text-[14px]"><RefreshCw size={14} /> Check new rows now</button>
          {s.sheets.last_sync && <span className="text-ink-mute">Last looked {s.sheets.last_sync}</span>}
          {s.sheets.error && <span className="text-bad">Last error: {s.sheets.error}</span>}
        </div>) : null },
  ];

  return (
    <section className="mt-12">
      <div className="eyebrow mb-1">Connected apps</div>
      <h2 className="text-[30px]">Send ads from where you already work</h2>
      <p className="text-ink-soft mt-1.5 max-w-2xl">Every ad goes through the same checks, whatever app it came from. Decisions made in one place show up everywhere.</p>
      <div className="grid md:grid-cols-3 gap-5 mt-6">
        {apps.map(({ icon: I, color, name, on, how, extra }) => (
          <div key={name} className="card !p-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-xl grid place-items-center" style={{ background: `${color}1A`, color }}><I size={20} /></span>
                <h3 className="text-[19px] whitespace-nowrap">{name}</h3>
              </div>
              <Dot on={on} />
            </div>
            <p className="text-ink-soft text-[15px] mt-3">{how}</p>
            {extra}
          </div>))}
      </div>
      {msg && <p className="mt-3 text-[14.5px] text-ink-soft">{msg}</p>}
    </section>
  );
}
