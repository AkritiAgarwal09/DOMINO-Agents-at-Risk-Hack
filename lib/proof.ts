// The record behind /how-it-works: what PRISM, Tavily and Merget did during the
// build. The numbers here were read from PRISM's API and from GitHub at the
// time in SNAPSHOT_AT. The page shows them first, then replaces the ones
// /api/proof can read live.

export const SNAPSHOT_AT = "7:50 PM ET, December 3, 2026";
export const REPO = "domino-hack/DOMINO-Agents-at-Risk-Hack";
export const REPO_URL = `https://github.com/${REPO}`;

export interface PullRequest {
  n: number;
  title: string;
  // "queue" was landed by the Merget app, "hand" by a person, "open" is still in the queue.
  landed: "queue" | "hand" | "open";
  // Eastern time the pull request reached main.
  at?: string;
}

export const PULL_REQUESTS: PullRequest[] = [
  { n: 1, title: "Add invoice verifier with supplier and project agents", landed: "queue", at: "7:01 PM" },
  { n: 2, title: "Add pitch script and submission form text", landed: "queue", at: "7:01 PM" },
  { n: 3, title: "Send a PRISM trace for every agent and every step", landed: "queue", at: "7:01 PM" },
  { n: 4, title: "Flag lookalike supplier names and check the billed customer", landed: "queue", at: "7:01 PM" },
  { n: 5, title: "Read permit renewals as one permit and stop failing on a missing permit", landed: "queue", at: "7:01 PM" },
  { n: 6, title: "Count a check the agent left out as unverified", landed: "queue", at: "7:01 PM" },
  { n: 7, title: "Add a sample invoice that was already funded", landed: "queue", at: "7:01 PM" },
  { n: 8, title: "Add a typecheck script", landed: "queue", at: "7:01 PM" },
  { n: 9, title: "Remove the duplicate env rule from .gitignore", landed: "queue", at: "7:01 PM" },
  { n: 10, title: "Let the file picker choose GIF invoices", landed: "queue", at: "7:01 PM" },
  { n: 11, title: "Reject uploads the extractor cannot read", landed: "queue", at: "7:01 PM" },
  { n: 12, title: "Write the README", landed: "queue", at: "7:01 PM" },
  { n: 13, title: "Turn on the Merget plugin for this repository", landed: "queue", at: "7:01 PM" },
  { n: 14, title: "Run the agents on PRISM's model proxy, and fix invoice extraction", landed: "queue", at: "7:37 PM" },
  { n: 15, title: "Add the Domino landing page and move the demo to /demo", landed: "queue", at: "7:37 PM" },
  { n: 16, title: "Add sample invoice materials", landed: "queue", at: "7:37 PM" },
  { n: 17, title: "Add a phone call that confirms the invoice at the end of a run", landed: "open" },
  { n: 18, title: "Add the four-speaker pitch script", landed: "open" },
  { n: 19, title: "Show the invoice going into Domino when a run starts, and add a reset", landed: "open" },
  { n: 20, title: "Domino Agents", landed: "hand", at: "7:42 PM" },
  { n: 21, title: "Name Izabella as the fourth speaker in the pitch script", landed: "open" },
];

// The two times Merget landed a group of pull requests with one push each batch.
export const MERGET_LANDINGS = [
  { at: "7:01 PM", prs: "#1 to #13", count: 13, note: "Certified in batches of 3, 4 and 5 with #13 on its own, each tested on top of the ones ahead of it, then pushed to main as one merge commit per pull request." },
  { at: "7:37 PM", prs: "#14 to #16", count: 3, note: "Each certified against the main it would land on, then pushed in order." },
];

// Conflicts Merget found before a merge was attempted.
export const MERGET_CONFLICTS = [
  { pr: 17, file: "app/page.tsx", against: "main", what: "The landing page (#15) moved the demo to /demo while #17 was still editing the old page. Merget reported the conflict on the pull request, and cleared it once the branch was brought onto the new main." },
  { pr: 19, file: "app/demo/page.tsx", against: "#17, before #17 had merged", what: "Two open pull requests edited the same lines of the demo. Merget tests each pull request on top of the ones ahead of it in the queue, so it saw this before either one reached main." },
];

// Read from PRISM's API at SNAPSHOT_AT.
export const PRISM_SNAPSHOT = {
  traces: 322,
  runs: 39,
  toolCalls: 52,
  proxyCalls: 76,
  costUsd: 0.12,
  guardrailChecks: 124,
  injectionBlocks: 3,
  piiFlags: 47,
  tests: 0,
};

export const PRISM_AGENTS = [
  { id: "invoice-extractor", name: "Invoice extractor", runsOn: "Model", traces: 38, does: "Reads the PDF, image or text into fields" },
  { id: "document-checker", name: "Document checker", runsOn: "Rules in code", traces: 16, does: "Line arithmetic, totals, required fields, date" },
  { id: "loan-file", name: "Loan file matcher", runsOn: "Rules in code", traces: 16, does: "Purchase order, supplier, amount, job site, already funded" },
  { id: "supplier-verifier", name: "Supplier verifier", runsOn: "Model + Tavily", traces: 55, does: "Finds the supplier in independent sources" },
  { id: "project-verifier", name: "Project verifier", runsOn: "Model + Tavily + NYC permits", traces: 68, does: "Finds the project, its parties and its permits" },
  { id: "funding-decision", name: "Funding decision", runsOn: "Rules in code", traces: 16, does: "Turns the checks into approve, hold or do not fund" },
  { id: "policy-assistant", name: "Policy assistant", runsOn: "Model", traces: 37, does: "Answers questions about the rules on /api/chat" },
];

// Searches the agents ran through Tavily, copied from the traces in PRISM.
export const TAVILY_QUERIES = [
  '"751 Lakefront Commons" Newport News Ferguson',
  "Ferguson Enterprises plumbing HVAC distributor copper tube",
  "Northline Mechanical LLC Monroe Louisiana",
  "Turner DPR Mortenson joint venture Meta Richland Parish Louisiana",
  "Meta Richland Parish data center Hyperion Holly Ridge construction",
];

// Shape of GET /api/proof. A null field means that source could not be read just now.
export interface LiveProof {
  at: string;
  prism: {
    traces: number;
    guardrails: { name: string; type: string; action: string; triggers: number }[];
    tests: number;
  } | null;
  github: { opened: number; merged: number; states: Record<number, "open" | "merged" | "closed">; titles: Record<number, string> } | null;
}
