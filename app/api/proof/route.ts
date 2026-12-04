import { connection } from "next/server";
import { REPO, type LiveProof } from "@/lib/proof";

// Live numbers for /how-it-works: trace and guardrail counts from PRISM, and
// pull request counts from GitHub. Each source is optional. If one cannot be
// read, its field is null and the page keeps the numbers it already shows.

const PRISM_HOST = process.env.PRISMTRACE_HOST || "https://api.prism.blockconvey.com";

async function getJson<T>(url: string, headers: Record<string, string>): Promise<T | null> {
  try {
    const res = await fetch(url, { headers, cache: "no-store", signal: AbortSignal.timeout(6_000) });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

async function readPrism(): Promise<LiveProof["prism"]> {
  const key = process.env.PRISMTRACE_API_KEY;
  const project = process.env.PRISMTRACE_PROJECT_ID;
  if (!key || !project) return null;
  const h = { "X-PRISMtrace-Key": key };
  const [stats, rules, tests] = await Promise.all([
    getJson<{ total_traces: number }>(`${PRISM_HOST}/api/stats?project_id=${project}`, h),
    getJson<{ per_rule: { rule_name: string; rule_type: string; action: string; enabled: boolean; triggers_30d: number }[] }>(`${PRISM_HOST}/api/guardrails/${project}/stats`, h),
    getJson<{ tests: unknown[] }>(`${PRISM_HOST}/api/boundary-check/tests?project_id=${project}`, h),
  ]);
  if (!stats || typeof stats.total_traces !== "number") return null;
  return {
    traces: stats.total_traces,
    guardrails: (rules?.per_rule ?? []).filter((r) => r.enabled).map((r) => ({ name: r.rule_name, type: r.rule_type, action: r.action, triggers: r.triggers_30d })),
    tests: Array.isArray(tests?.tests) ? tests.tests.length : 0,
  };
}

async function readGithub(): Promise<LiveProof["github"]> {
  const pulls = await getJson<{ number: number; title: string; state: string; merged_at: string | null }[]>(`https://api.github.com/repos/${REPO}/pulls?state=all&per_page=100`, {
    Accept: "application/vnd.github+json",
    "User-Agent": "invoice-verifier",
  });
  if (!Array.isArray(pulls) || !pulls.length) return null;
  const states: Record<number, "open" | "merged" | "closed"> = {};
  const titles: Record<number, string> = {};
  for (const p of pulls) {
    states[p.number] = p.merged_at ? "merged" : p.state === "open" ? "open" : "closed";
    titles[p.number] = p.title;
  }
  return { opened: pulls.length, merged: pulls.filter((p) => p.merged_at).length, states, titles };
}

// GitHub allows 60 requests an hour without a token, so answers are kept for a minute.
let cached: { until: number; body: LiveProof } | null = null;

export async function GET() {
  await connection();
  if (!cached || Date.now() > cached.until) {
    const [prism, github] = await Promise.all([readPrism(), readGithub()]);
    cached = { until: Date.now() + 60_000, body: { at: new Date().toISOString(), prism, github } };
  }
  return Response.json(cached.body, { headers: { "Cache-Control": "no-store" } });
}
