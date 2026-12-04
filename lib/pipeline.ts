import { extractInvoice, MODEL, Recorder, runVerifier, type InvoiceInput, type Verdict } from "./agents";
import { callbackCheck, callbackEnabled, confirmByPhone, skippedCall } from "./callback";
import { documentChecks } from "./checks";
import { loanFileChecks } from "./loanfile";
import { prismEnabled, sendAgentTrace } from "./prism";
import { RISK_WEIGHT as WEIGHT, type CallResult, type Check, type Decision, type Invoice, type Packet, type Step, type StreamEvent } from "./types";

export type Progress = Extract<StreamEvent, { type: "invoice" | "checks" | "call" | "status" }>;

function decide(checks: Check[], agentsCompleted: boolean): { decision: Decision; riskScore: number } {
  const riskScore = Math.min(100, checks.reduce((s, c) => s + WEIGHT[c.status], 0));
  const fails = checks.filter((c) => c.status === "fail").length;
  const open = checks.filter((c) => c.status === "flag" || c.status === "unknown").length;
  // Never approve when an agent failed to report: missing evidence is not a pass.
  if (fails > 0) return { decision: "reject", riskScore };
  if (open > 0 || !agentsCompleted) return { decision: "review", riskScore: Math.max(riskScore, agentsCompleted ? 0 : 40) };
  return { decision: "approve", riskScore };
}

const LABEL: Record<Decision, string> = {
  approve: "Approve funding",
  review: "Hold for human review",
  reject: "Do not fund",
};

function writeMemo(decision: Decision, riskScore: number, checks: Check[], summaries: { supplier: string; project: string; loanFile: string }, callback: CallResult | null) {
  const count = (s: Check["status"]) => checks.filter((c) => c.status === s).length;
  const issues = checks.filter((c) => c.status === "fail" || c.status === "flag");
  const lines = [
    `${LABEL[decision]}. Risk score ${riskScore}/100: ${count("pass")} checks passed, ${count("flag")} flagged, ${count("fail")} failed, ${count("unknown")} could not be determined.`,
  ];
  if (issues.length) lines.push("Issues: " + issues.map((c) => `${c.name} (${c.status}) - ${c.finding}`).join(" "));
  if (summaries.loanFile) lines.push(`Loan file: ${summaries.loanFile}`);
  if (summaries.supplier) lines.push(`Supplier: ${summaries.supplier}`);
  if (summaries.project) lines.push(`Project: ${summaries.project}`);
  if (callback) lines.push(`Phone confirmation: ${callback.note}`);
  return lines.join("\n\n");
}

// `call` asks for a phone confirmation at the end. It is off unless the caller
// turns it on, so PRISM tests and the chat endpoint never ring a phone.
export async function verifyInvoice(input: InvoiceInput, emit: (s: Step) => void = () => {}, progress: (e: Progress) => void = () => {}, opts: { call?: boolean } = {}): Promise<Packet> {
  const t0 = Date.now();
  const runId = crypto.randomUUID();

  const extractor = new Recorder(runId, "invoice-extractor", emit);
  const invoiceInput = input.text ?? `[file] ${input.file?.name ?? "upload"}`;
  let invoice: Invoice;
  try {
    invoice = await extractInvoice(input, extractor);
  } catch (e) {
    // A run that dies before any check ran is still traced, so the failure shows up in PRISM.
    const msg = e instanceof Error ? e.message : String(e);
    if (!extractor.steps.length) extractor.add("llm", "Extract invoice fields", invoiceInput.slice(0, 600), msg, t0, "error");
    await sendAgentTrace(runId, { agentId: "invoice-extractor", agentName: "Invoice extractor", model: MODEL, input: invoiceInput, output: `Could not read the invoice: ${msg}`, latencyMs: Date.now() - t0, inputTokens: extractor.inputTokens, outputTokens: extractor.outputTokens, steps: extractor.steps, metadata: { run_id: runId, outcome: "error" } });
    throw e;
  }
  progress({ type: "invoice", invoice });

  const docRec = new Recorder(runId, "document-checker", emit);
  const d0 = Date.now();
  const docChecks = documentChecks(invoice);
  docRec.add("check", "Arithmetic and required-field checks", `${invoice.line_items.length} line items, total ${invoice.total ?? "?"}`, docChecks.map((c) => `${c.name}: ${c.status}`).join(" | "), d0);
  progress({ type: "checks", group: "document", checks: docChecks, summary: "" });

  // Lender's own records: is this invoice against a purchase order we funded?
  const loanRec = new Recorder(runId, "loan-file", emit);
  const l0 = Date.now();
  const loan = loanFileChecks(invoice);
  loanRec.add("check", "Match invoice to the loan file", `PO ${invoice.project.po_number ?? "none"}, invoice ${invoice.invoice_number ?? "?"}`, `${loan.summary}\n${loan.checks.map((c) => `${c.name}: ${c.status}`).join(" | ")}`, l0);
  progress({ type: "checks", group: "loan_file", checks: loan.checks, summary: loan.summary, evidence: { loanFile: loan.match } });

  const supplierRec = new Recorder(runId, "supplier-verifier", emit);
  const projectRec = new Recorder(runId, "project-verifier", emit);
  const attempt = async (kind: "supplier" | "project", rec: Recorder): Promise<Verdict> => {
    try {
      return await runVerifier(kind, invoice, rec);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      rec.add("decision", `Submit ${kind} verdict`, "", `Agent error: ${msg}`, Date.now(), "error");
      return { checks: [], summary: `The ${kind} agent failed: ${msg}` };
    }
  };
  const settle = async (kind: "supplier" | "project", rec: Recorder) => {
    const v = await attempt(kind, rec);
    progress({ type: "checks", group: kind, checks: v.checks, summary: v.summary, evidence: kind === "project" ? { permits: v.permits ?? [], permitSources: v.permitSources ?? [] } : undefined });
    return v;
  };
  const [supplier, project] = await Promise.all([settle("supplier", supplierRec), settle("project", projectRec)]);

  const checks = [...docChecks, ...loan.checks, ...supplier.checks, ...project.checks];
  const agentsCompleted = supplier.checks.length > 0 && project.checks.length > 0;

  // Phone confirmation, when asked for. The call is the last piece of evidence:
  // its result is one more check, weighed by the same rules as the rest.
  const callRec = new Recorder(runId, "callback-agent", emit);
  let callback: CallResult | null = null;
  if (opts.call) {
    if (!callbackEnabled()) {
      callback = skippedCall("Phone confirmation is not set up on this deployment.");
    } else if (decide(checks, agentsCompleted).decision === "reject") {
      callback = skippedCall("No call was placed. The invoice already failed a check, so there is nothing to confirm.");
      callRec.add("decision", "Skip the phone call", "", callback.note, Date.now());
    } else {
      progress({ type: "status", message: "Calling to confirm the invoice" });
      callback = await confirmByPhone(invoice, callRec, (c) => progress({ type: "call", call: c }));
      const check = callbackCheck(callback, invoice);
      checks.push(check);
      callRec.add("decision", "Phone confirmation", callback.to, `${check.status}: ${callback.note}`, Date.now());
    }
    progress({ type: "call", call: callback });
  }

  const { decision, riskScore } = decide(checks, agentsCompleted);
  const summaries = { supplier: supplier.summary, project: project.summary, loanFile: loan.summary };
  const permits = project.permits ?? [];
  const memo = writeMemo(decision, riskScore, checks, summaries, callback);

  const decisionRec = new Recorder(runId, "funding-decision", emit);
  decisionRec.add("decision", LABEL[decision], `${checks.length} checks`, `Risk score ${riskScore}/100`, Date.now());

  progress({ type: "status", message: prismEnabled() ? "Sending agent traces to PRISM" : "Sealing the packet" });

  // PRISM: one trace per agent and one per step, grouped into one session by runId.
  const invoiceLine = `Invoice ${invoice.invoice_number ?? "?"} from ${invoice.supplier.name ?? "?"} for ${invoice.project.name ?? invoice.project.address ?? "?"}, total ${invoice.total ?? "?"}`;
  const meta = { run_id: runId, decision, risk_score: riskScore, invoice_number: invoice.invoice_number, supplier: invoice.supplier.name };
  const describe = (cs: Check[], summary: string) => `${summary}\n${cs.map((c) => `- ${c.name}: ${c.status}. ${c.finding}`).join("\n")}`;
  const tally = (cs: Check[]) => ({ checks_passed: cs.filter((c) => c.status === "pass").length, checks_flagged: cs.filter((c) => c.status === "flag").length, checks_failed: cs.filter((c) => c.status === "fail").length, checks_unknown: cs.filter((c) => c.status === "unknown").length });
  const results = await Promise.all([
    sendAgentTrace(runId, { agentId: "invoice-extractor", agentName: "Invoice extractor", model: MODEL, input: invoiceInput, output: JSON.stringify(invoice), latencyMs: sum(extractor.steps), inputTokens: extractor.inputTokens, outputTokens: extractor.outputTokens, steps: extractor.steps, metadata: meta }),
    sendAgentTrace(runId, { agentId: "document-checker", agentName: "Document checker", model: "rules-v1", input: `Check the arithmetic and required fields. ${invoiceLine}`, output: describe(docChecks, "Arithmetic and required-field checks."), latencyMs: sum(docRec.steps), inputTokens: 0, outputTokens: 0, steps: docRec.steps, metadata: { ...meta, ...tally(docChecks) } }),
    sendAgentTrace(runId, { agentId: "loan-file", agentName: "Loan file matcher", model: "rules-v1", input: `Match the invoice to the loan file. ${invoiceLine}`, output: describe(loan.checks, loan.summary), latencyMs: sum(loanRec.steps), inputTokens: 0, outputTokens: 0, steps: loanRec.steps, metadata: { ...meta, ...tally(loan.checks) } }),
    sendAgentTrace(runId, { agentId: "supplier-verifier", agentName: "Supplier verifier", model: MODEL, input: `Verify the supplier. ${invoiceLine}`, output: describe(supplier.checks, supplier.summary), latencyMs: sum(supplierRec.steps), inputTokens: supplierRec.inputTokens, outputTokens: supplierRec.outputTokens, steps: supplierRec.steps, metadata: { ...meta, ...tally(supplier.checks) } }),
    sendAgentTrace(runId, { agentId: "project-verifier", agentName: "Project verifier", model: MODEL, input: `Verify the project. ${invoiceLine}`, output: describe(project.checks, project.summary), latencyMs: sum(projectRec.steps), inputTokens: projectRec.inputTokens, outputTokens: projectRec.outputTokens, steps: projectRec.steps, metadata: { ...meta, ...tally(project.checks) } }),
    ...(callRec.steps.length
      ? [sendAgentTrace(runId, { agentId: "callback-agent", agentName: "Callback agent", model: callRec.inputTokens ? MODEL : "elevenlabs-agents", input: `Confirm the invoice by phone. ${invoiceLine}`, output: [callback?.note, ...(callback?.transcript ?? []).map((t) => `${t.role === "agent" ? "Agent" : "Person"}: ${t.text}`)].filter(Boolean).join("\n"), latencyMs: sum(callRec.steps), inputTokens: callRec.inputTokens, outputTokens: callRec.outputTokens, steps: callRec.steps, metadata: { ...meta, call_status: callback?.status, conversation_id: callback?.conversationId } })]
      : []),
    sendAgentTrace(runId, { agentId: "funding-decision", agentName: "Funding decision", model: "rules-v1", input: invoiceLine, output: memo, latencyMs: Date.now() - t0, inputTokens: 0, outputTokens: 0, steps: decisionRec.steps, metadata: { ...meta, ...tally(checks), agents_completed: agentsCompleted } }),
  ]);
  const prismSent = results.reduce((n, r) => n + r.sent, 0);
  const prismErrors = results.flatMap((r) => r.errors);

  return {
    runId,
    invoice,
    checks,
    riskScore,
    decision,
    memo,
    summaries,
    evidence: { loanFile: loan.match, permits, permitSources: project.permitSources ?? [] },
    callback,
    steps: [...extractor.steps, ...docRec.steps, ...loanRec.steps, ...supplierRec.steps, ...projectRec.steps, ...callRec.steps, ...decisionRec.steps].sort((a, b) => a.startedAt.localeCompare(b.startedAt)),
    prism: { enabled: prismEnabled(), sent: prismSent, errors: prismErrors },
    durationMs: Date.now() - t0,
  };
}

const sum = (steps: Step[]) => steps.reduce((s, x) => s + x.durationMs, 0);
