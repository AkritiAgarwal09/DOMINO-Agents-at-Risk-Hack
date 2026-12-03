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

export type CheckStatus = "pass" | "flag" | "fail" | "unknown";
export type CheckGroup = "document" | "supplier" | "project";

export interface Check {
  group: CheckGroup;
  name: string;
  status: CheckStatus;
  finding: string;
  sources: string[];
}

export type Decision = "approve" | "review" | "reject";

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
  summaries: { supplier: string; project: string };
  steps: Step[];
  prism: { enabled: boolean; sent: number; errors: string[] };
  durationMs: number;
}

export type StreamEvent =
  | { type: "step"; step: Step }
  | { type: "status"; message: string }
  | { type: "packet"; packet: Packet }
  | { type: "error"; message: string };
