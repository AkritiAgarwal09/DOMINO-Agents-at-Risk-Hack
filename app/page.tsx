"use client";

import { useRef, useState } from "react";
import { SAMPLES } from "@/lib/samples";
import type { Check, CheckGroup, CheckStatus, Decision, Packet, Step, StreamEvent } from "@/lib/types";

const DECISION: Record<Decision, { label: string; cls: string }> = {
  approve: { label: "Approve funding", cls: "bg-emerald-600" },
  review: { label: "Hold for human review", cls: "bg-amber-500" },
  reject: { label: "Do not fund", cls: "bg-rose-600" },
};

const STATUS: Record<CheckStatus, { label: string; cls: string }> = {
  pass: { label: "Pass", cls: "bg-emerald-100 text-emerald-800 ring-emerald-600/20" },
  flag: { label: "Flag", cls: "bg-amber-100 text-amber-900 ring-amber-600/30" },
  fail: { label: "Fail", cls: "bg-rose-100 text-rose-800 ring-rose-600/20" },
  unknown: { label: "Unknown", cls: "bg-slate-100 text-slate-700 ring-slate-500/20" },
};

const GROUPS: { id: CheckGroup; title: string; by: string }[] = [
  { id: "supplier", title: "Supplier verification", by: "Supplier agent, independent web sources" },
  { id: "project", title: "Project verification", by: "Project agent, independent web sources" },
  { id: "document", title: "Document checks", by: "Deterministic rules, no model" },
];

const AGENT_LABEL: Record<string, string> = {
  "invoice-extractor": "Extractor",
  "document-checker": "Document rules",
  "supplier-verifier": "Supplier agent",
  "project-verifier": "Project agent",
  "funding-decision": "Decision",
};

const AGENT_CLS: Record<string, string> = {
  "invoice-extractor": "bg-sky-100 text-sky-800",
  "document-checker": "bg-slate-200 text-slate-800",
  "supplier-verifier": "bg-violet-100 text-violet-800",
  "project-verifier": "bg-teal-100 text-teal-800",
  "funding-decision": "bg-slate-800 text-white",
};

const money = (n: number | null | undefined) => (n == null ? "-" : n.toLocaleString("en-US", { style: "currency", currency: "USD" }));

function readFile(file: File): Promise<{ mediaType: string; data: string; name: string }> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve({ mediaType: file.type, data: String(r.result).split(",")[1] ?? "", name: file.name });
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}

export default function Home() {
  const [text, setText] = useState(SAMPLES[0].text);
  const [sampleId, setSampleId] = useState<string | null>(SAMPLES[0].id);
  const [file, setFile] = useState<File | null>(null);
  const [running, setRunning] = useState(false);
  const [steps, setSteps] = useState<Step[]>([]);
  const [packet, setPacket] = useState<Packet | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function run() {
    setRunning(true);
    setSteps([]);
    setPacket(null);
    setError(null);
    try {
      const body = file ? { file: await readFile(file) } : { text };
      const res = await fetch("/api/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!res.ok || !res.body) {
        const j = await res.json().catch(() => null);
        throw new Error(j?.error ?? `Request failed (${res.status})`);
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const ev = JSON.parse(line) as StreamEvent;
          if (ev.type === "step") setSteps((s) => [...s, ev.step]);
          else if (ev.type === "packet") setPacket(ev.packet);
          else if (ev.type === "error") setError(ev.message);
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setRunning(false);
    }
  }

  const shownSteps = packet?.steps ?? steps;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-baseline justify-between gap-2 px-5 py-4">
          <div>
            <h1 className="text-lg font-semibold tracking-tight">Invoice Verifier</h1>
            <p className="text-sm text-slate-600">Checks a subcontractor&apos;s materials invoice before it is funded: is the supplier real, and is the job real?</p>
          </div>
          <p className="text-xs text-slate-500">Every agent step is traced in PRISM</p>
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl gap-5 px-5 py-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        {/* Input */}
        <section className="space-y-3">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <h2 className="text-sm font-semibold">Invoice</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {SAMPLES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  title={s.hint}
                  onClick={() => {
                    setText(s.text);
                    setSampleId(s.id);
                    setFile(null);
                    if (fileRef.current) fileRef.current.value = "";
                  }}
                  className={`rounded-full border px-3 py-1 text-xs font-medium ${sampleId === s.id && !file ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white text-slate-700 hover:border-slate-500"}`}
                >
                  {s.label}
                </button>
              ))}
            </div>
            <textarea
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setSampleId(null);
              }}
              disabled={!!file}
              spellCheck={false}
              className="mt-3 h-[26rem] w-full resize-y rounded-lg border border-slate-300 bg-slate-50 p-3 font-mono text-xs leading-relaxed text-slate-800 focus:border-slate-500 focus:outline-none disabled:opacity-40"
              placeholder="Paste invoice text here"
            />
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <label className="text-xs text-slate-600">
                <span className="mr-2">or upload a PDF or image</span>
                <input ref={fileRef} type="file" accept="application/pdf,image/png,image/jpeg,image/webp" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="text-xs" />
              </label>
              <button
                type="button"
                onClick={run}
                disabled={running || (!file && !text.trim())}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {running ? "Verifying..." : "Verify invoice"}
              </button>
            </div>
          </div>

          <Activity steps={shownSteps} running={running} />
        </section>

        {/* Result */}
        <section className="space-y-3">
          {error && <div className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-800">{error}</div>}
          {!packet && !error && (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-sm text-slate-500">
              {running ? "The agents are working. Their steps appear on the left as they happen." : "Pick a sample or paste an invoice, then run the verification. The evidence packet appears here."}
            </div>
          )}
          {packet && <PacketView packet={packet} />}
        </section>
      </main>
    </div>
  );
}

function PacketView({ packet }: { packet: Packet }) {
  const d = DECISION[packet.decision];
  const inv = packet.invoice;
  const count = (s: CheckStatus) => packet.checks.filter((c) => c.status === s).length;
  return (
    <>
      <div className={`rounded-xl p-5 text-white ${d.cls}`}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide opacity-90">Recommendation</p>
            <p className="text-2xl font-semibold">{d.label}</p>
          </div>
          <div className="text-right">
            <p className="text-xs font-medium uppercase tracking-wide opacity-90">Risk score</p>
            <p className="text-2xl font-semibold tabular-nums">{packet.riskScore}/100</p>
          </div>
        </div>
        <p className="mt-3 text-sm opacity-95">
          {count("pass")} passed, {count("flag")} flagged, {count("fail")} failed, {count("unknown")} unknown. Finished in {(packet.durationMs / 1000).toFixed(0)}s.
        </p>
      </div>

      <div className="grid gap-x-6 gap-y-2 rounded-xl border border-slate-200 bg-white p-4 text-sm sm:grid-cols-2">
        <Field label="Supplier" value={inv.supplier.name} />
        <Field label="Invoice" value={[inv.invoice_number, inv.invoice_date].filter(Boolean).join(" · ")} />
        <Field label="Project" value={inv.project.name ?? inv.project.address} />
        <Field label="Total" value={money(inv.total)} />
        <Field label="Billed to" value={inv.bill_to.name} />
        <Field label="Ship to" value={inv.ship_to_address} />
      </div>

      {GROUPS.map((g) => {
        const checks = packet.checks.filter((c) => c.group === g.id);
        const summary = g.id === "supplier" ? packet.summaries.supplier : g.id === "project" ? packet.summaries.project : "";
        return (
          <div key={g.id} className="rounded-xl border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-4 py-3">
              <h3 className="text-sm font-semibold">{g.title}</h3>
              <p className="text-xs text-slate-500">{g.by}</p>
              {summary && <p className="mt-2 text-sm text-slate-700">{summary}</p>}
            </div>
            {checks.length === 0 ? (
              <p className="px-4 py-3 text-sm text-slate-500">No result. This counts against approval.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {checks.map((c, i) => (
                  <CheckRow key={i} check={c} />
                ))}
              </ul>
            )}
          </div>
        );
      })}

      <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-600">
        <p>
          <span className="font-semibold text-slate-800">PRISM: </span>
          {packet.prism.enabled
            ? packet.prism.errors.length
              ? `Tracing is on, but ${packet.prism.errors.length} request(s) failed: ${packet.prism.errors.join("; ")}`
              : `${packet.prism.sent} agent traces sent. Session ${packet.runId}`
            : "Tracing is not configured on this deployment."}
        </p>
      </div>
    </>
  );
}

function Field({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="truncate font-medium text-slate-900" title={value ?? ""}>
        {value || "-"}
      </p>
    </div>
  );
}

function CheckRow({ check }: { check: Check }) {
  const s = STATUS[check.status];
  return (
    <li className="flex gap-3 px-4 py-3">
      <span className={`mt-0.5 h-fit w-[4.5rem] shrink-0 rounded-md px-2 py-0.5 text-center text-xs font-semibold ring-1 ring-inset ${s.cls}`}>{s.label}</span>
      <div className="min-w-0">
        <p className="text-sm font-medium">{check.name}</p>
        <p className="text-sm text-slate-700">{check.finding}</p>
        {check.sources.length > 0 && (
          <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs">
            {check.sources.map((u) => (
              <a key={u} href={u} target="_blank" rel="noreferrer" className="max-w-full truncate text-sky-700 underline decoration-sky-300 hover:decoration-sky-700">
                {hostOf(u)}
              </a>
            ))}
          </p>
        )}
      </div>
    </li>
  );
}

function hostOf(u: string) {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return u;
  }
}

function Activity({ steps, running }: { steps: Step[]; running: boolean }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <h2 className="text-sm font-semibold">What the agents did</h2>
        <span className="text-xs text-slate-500">{running ? "live" : steps.length ? `${steps.length} steps` : ""}</span>
      </div>
      {steps.length === 0 ? (
        <p className="px-4 py-3 text-sm text-slate-500">{running ? "Reading the invoice..." : "Nothing yet."}</p>
      ) : (
        <ol className="max-h-[28rem] divide-y divide-slate-100 overflow-y-auto">
          {steps.map((s) => (
            <li key={s.id} className="px-4 py-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${AGENT_CLS[s.agent] ?? "bg-slate-100"}`}>{AGENT_LABEL[s.agent] ?? s.agent}</span>
                <span className="text-sm font-medium">{s.name}</span>
                {s.status === "error" && <span className="text-xs font-semibold text-rose-700">error</span>}
                <span className="ml-auto text-xs tabular-nums text-slate-400">{(s.durationMs / 1000).toFixed(1)}s</span>
              </div>
              {s.kind === "tool" && s.input && <p className="mt-1 break-words font-mono text-xs text-slate-700">{s.input}</p>}
              {s.output && <p className="mt-1 line-clamp-3 whitespace-pre-line break-words text-xs text-slate-500">{s.output}</p>}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
