import { z } from "zod";

export const InvoiceSchema = z.object({
  invoice_number: z.string().nullable(),
  invoice_date: z.string().nullable(),
  due_date: z.string().nullable(),
  supplier: z.object({
    name: z.string().nullable(),
    address: z.string().nullable(),
    phone: z.string().nullable(),
    email: z.string().nullable(),
    website: z.string().nullable(),
    tax_id: z.string().nullable(),
  }),
  bill_to: z.object({
    name: z.string().nullable(),
    address: z.string().nullable(),
  }),
  project: z.object({
    name: z.string().nullable(),
    address: z.string().nullable(),
    general_contractor: z.string().nullable(),
    owner: z.string().nullable(),
    po_number: z.string().nullable(),
  }),
  ship_to_address: z.string().nullable(),
  line_items: z.array(
    z.object({
      description: z.string(),
      quantity: z.number().nullable(),
      unit: z.string().nullable(),
      unit_price: z.number().nullable(),
      amount: z.number().nullable(),
    }),
  ),
  subtotal: z.number().nullable(),
  tax: z.number().nullable(),
  freight: z.number().nullable(),
  total: z.number().nullable(),
  payment_instructions: z.string().nullable(),
});

export type Invoice = z.infer<typeof InvoiceSchema>;

// What the model is asked to fill in. The API allows 16 nullable fields in an
// output schema and the invoice has 26, so text fields here are plain strings:
// the model writes "" for text that is not on the invoice, and fromExtraction
// turns that back into null. Only the seven numbers stay nullable.
const text = z.string();
export const InvoiceExtractionSchema = z.object({
  invoice_number: text,
  invoice_date: text,
  due_date: text,
  supplier: z.object({ name: text, address: text, phone: text, email: text, website: text, tax_id: text }),
  bill_to: z.object({ name: text, address: text }),
  project: z.object({ name: text, address: text, general_contractor: text, owner: text, po_number: text }),
  ship_to_address: text,
  line_items: z.array(
    z.object({
      description: text,
      quantity: z.number().nullable(),
      unit: text,
      unit_price: z.number().nullable(),
      amount: z.number().nullable(),
    }),
  ),
  subtotal: z.number().nullable(),
  tax: z.number().nullable(),
  freight: z.number().nullable(),
  total: z.number().nullable(),
  payment_instructions: text,
});

function blanksToNull(v: unknown): unknown {
  if (typeof v === "string") return v.trim() === "" ? null : v;
  if (Array.isArray(v)) return v.map(blanksToNull);
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, blanksToNull(x)]));
  return v;
}

export function fromExtraction(x: z.infer<typeof InvoiceExtractionSchema>): Invoice {
  const inv = blanksToNull(x) as Invoice;
  // A line's description is the one text field that is never null.
  inv.line_items = inv.line_items.map((l) => ({ ...l, description: l.description ?? "" }));
  return InvoiceSchema.parse(inv);
}

export type CheckStatus = "pass" | "flag" | "fail" | "unknown";
// Points each check status adds to the risk score. Shared by the decision rules
// and the live score in the UI.
export const RISK_WEIGHT: Record<CheckStatus, number> = { pass: 0, unknown: 8, flag: 15, fail: 35 };
export type CheckGroup = "document" | "loan_file" | "supplier" | "project" | "callback";

export interface Check {
  group: CheckGroup;
  name: string;
  status: CheckStatus;
  finding: string;
  sources: string[];
}

// A permit from a public register, as pulled by the project agent.
export interface PermitRecord {
  permit: string;
  jobFiling: string;
  address: string;
  workType: string;
  permittee: string;
  owner: string;
  status: string;
  // First issue date, latest renewal date and latest expiry across all renewals.
  issued: string | null;
  renewed: string | null;
  expires: string | null;
  estimatedCost: number | null;
  description: string;
}

// What the lender's loan file holds for the purchase order on the invoice.
export interface LoanFileMatch {
  loanId: string;
  borrower: string;
  project: string;
  generalContractor: string;
  jobSite: string;
  purchaseOrder: { po: string; supplier: string; amount: number } | null;
}

export type Decision = "approve" | "review" | "reject";

// The phone call that asks whether the supplier issued the invoice.
// "calling" is only seen while the call is on. "skipped" means no call was placed.
export interface CallResult {
  status: "calling" | "confirmed" | "denied" | "unclear" | "no_answer" | "error" | "skipped";
  // Who was rung, with the number cut down to its last four digits.
  to: string;
  note: string;
  transcript: { role: "agent" | "person"; text: string }[];
  conversationId: string | null;
  durationMs: number;
}

export interface Step {
  id: string;
  agent: string;
  kind: "llm" | "tool" | "check" | "decision";
  name: string;
  input: string;
  output: string;
  startedAt: string;
  endedAt: string;
  durationMs: number;
  status: "ok" | "error";
}

export interface Packet {
  runId: string;
  invoice: Invoice;
  checks: Check[];
  riskScore: number;
  decision: Decision;
  memo: string;
  summaries: { supplier: string; project: string; loanFile: string };
  // The records the checks were run against, kept with the packet.
  evidence: { loanFile: LoanFileMatch | null; permits: PermitRecord[]; permitSources: string[] };
  // Null when the run did not ask for a phone confirmation.
  callback: CallResult | null;
  steps: Step[];
  prism: { enabled: boolean; sent: number; errors: string[] };
  durationMs: number;
}

// "invoice" and "checks" arrive as each stage finishes, so the packet can be
// shown filling in before the final "packet" event.
export type StreamEvent =
  | { type: "step"; step: Step }
  | { type: "invoice"; invoice: Invoice }
  | { type: "checks"; group: CheckGroup; checks: Check[]; summary: string; evidence?: Partial<Packet["evidence"]> }
  | { type: "call"; call: CallResult }
  | { type: "status"; message: string }
  | { type: "packet"; packet: Packet }
  | { type: "error"; message: string };
