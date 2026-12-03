import { extractInvoice, MODEL, Recorder, runVerifier, type InvoiceInput } from "./agents";
import { documentChecks } from "./checks";
import { prismEnabled, sendAgentTrace } from "./prism";
import type { Check, Decision, Packet, Step } from "./types";

const WEIGHT = { pass: 0, unknown: 8, flag: 15, fail: 35 } as const;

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

function writeMemo(decision: Decision, riskScore: number, checks: Check[], summaries: { supplier: string; project: string }) {
  const count = (s: Check["status"]) => checks.filter((c) => c.status === s).length;
  const issues = checks.filter((c) => c.status === "fail" || c.status === "flag");
  const lines = [
    `${LABEL[decision]}. Risk score ${riskScore}/100: ${count("pass")} checks passed, ${count("flag")} flagged, ${count("fail")} failed, ${count("unknown")} could not be determined.`,
  ];
  if (issues.length) lines.push("Issues: " + issues.map((c) => `${c.name} (${c.status}) - ${c.finding}`).join(" "));
  if (summaries.supplier) lines.push(`Supplier: ${summaries.supplier}`);
  if (summaries.project) lines.push(`Project: ${summaries.project}`);
  return lines.join("\n\n");
}

export async function verifyInvoice(input: InvoiceInput, emit: (s: Step) => void = () => {}): Promise<Packet> {
  const t0 = Date.now();
  const runId = crypto.randomUUID();

  const extractor = new Recorder(runId, "invoice-extractor", emit);
  const invoice = await extractInvoice(input, extractor);

  const docRec = new Recorder(runId, "document-checker", emit);
  const d0 = Date.now();
  const docChecks = documentChecks(invoice);
  docRec.add("check", "Arithmetic and required-field checks", `${invoice.line_items.length} line items, total ${invoice.total ?? "?"}`, docChecks.map((c) => `${c.name}: ${c.status}`).join(" | "), d0);

  const supplierRec = new Recorder(runId, "supplier-verifier", emit);
  const projectRec = new Recorder(runId, "project-verifier", emit);
  const settle = async (kind: "supplier" | "project", rec: Recorder) => {
    try {
      return await runVerifier(kind, invoice, rec);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      rec.add("decision", `Submit ${kind} verdict`, "", `Agent error: ${msg}`, Date.now(), "error");
      return { checks: [], summary: `The ${kind} agent failed: ${msg}` };
    }
  };
  const [supplier, project] = await Promise.all([settle("supplier", supplierRec), settle("project", projectRec)]);

  const checks = [...docChecks, ...supplier.checks, ...project.checks];
  const agentsCompleted = supplier.checks.length > 0 && project.checks.length > 0;
  const { decision, riskScore } = decide(checks, agentsCompleted);
  const summaries = { supplier: supplier.summary, project: project.summary };
  const memo = writeMemo(decision, riskScore, checks, summaries);

  const decisionRec = new Recorder(runId, "funding-decision", emit);
  decisionRec.add("decision", LABEL[decision], `${checks.length} checks`, `Risk score ${riskScore}/100`, Date.now());

  // PRISM: one trace per agent, grouped into one session by runId.
  const invoiceLine = `Invoice ${invoice.invoice_number ?? "?"} from ${invoice.supplier.name ?? "?"} for ${invoice.project.name ?? invoice.project.address ?? "?"}, total ${invoice.total ?? "?"}`;
  const meta = { run_id: runId, decision, risk_score: riskScore, invoice_number: invoice.invoice_number, supplier: invoice.supplier.name };
  const describe = (cs: Check[], summary: string) => `${summary}\n${cs.map((c) => `- ${c.name}: ${c.status}. ${c.finding}`).join("\n")}`;
  const prismErrors = (
    await Promise.all([
      sendAgentTrace(runId, { agentId: "invoice-extractor", agentName: "Invoice extractor", model: MODEL, input: input.text ?? `[file] ${input.file?.name ?? "upload"}`, output: JSON.stringify(invoice), latencyMs: sum(extractor.steps), inputTokens: extractor.inputTokens, outputTokens: extractor.outputTokens, steps: extractor.steps, metadata: meta }),
      sendAgentTrace(runId, { agentId: "supplier-verifier", agentName: "Supplier verifier", model: MODEL, input: `Verify the supplier. ${invoiceLine}`, output: describe(supplier.checks, supplier.summary), latencyMs: sum(supplierRec.steps), inputTokens: supplierRec.inputTokens, outputTokens: supplierRec.outputTokens, steps: supplierRec.steps, metadata: meta }),
      sendAgentTrace(runId, { agentId: "project-verifier", agentName: "Project verifier", model: MODEL, input: `Verify the project. ${invoiceLine}`, output: describe(project.checks, project.summary), latencyMs: sum(projectRec.steps), inputTokens: projectRec.inputTokens, outputTokens: projectRec.outputTokens, steps: projectRec.steps, metadata: meta }),
      sendAgentTrace(runId, { agentId: "funding-decision", agentName: "Funding decision", model: "rules-v1", input: invoiceLine, output: memo, latencyMs: Date.now() - t0, inputTokens: 0, outputTokens: 0, steps: [...docRec.steps, ...decisionRec.steps], metadata: meta }),
    ])
  ).flat();

  return {
    runId,
    invoice,
    checks,
    riskScore,
    decision,
    memo,
    summaries,
    steps: [...extractor.steps, ...docRec.steps, ...supplierRec.steps, ...projectRec.steps, ...decisionRec.steps].sort((a, b) => a.startedAt.localeCompare(b.startedAt)),
    prism: { enabled: prismEnabled(), sent: prismEnabled() ? 4 : 0, errors: prismErrors },
    durationMs: Date.now() - t0,
  };
}

const sum = (steps: Step[]) => steps.reduce((s, x) => s + x.durationMs, 0);
