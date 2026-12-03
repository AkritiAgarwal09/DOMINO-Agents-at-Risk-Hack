// PRISM by Block Convey. Every run sends:
//   - one trace per agent, with a span for every step it took, and
//   - one trace per step (each model call, tool call, check and decision),
// all grouped into one session by the run id.
// Docs: https://blockconvey.com/docs — POST /api/traces and POST /api/spans/ingest.
import type { Step } from "./types";

const HOST = process.env.PRISMTRACE_HOST || "https://api.prism.blockconvey.com";

export function prismEnabled() {
  return Boolean(process.env.PRISMTRACE_API_KEY && process.env.PRISMTRACE_PROJECT_ID);
}

// Step traces are on unless PRISMTRACE_STEP_TRACES=0.
const stepTracesEnabled = () => process.env.PRISMTRACE_STEP_TRACES !== "0";

async function postOnce(path: string, body: unknown): Promise<{ error: string | null; retry: boolean }> {
  try {
    const res = await fetch(HOST + path, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-PRISMtrace-Key": process.env.PRISMTRACE_API_KEY!,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      return { error: `${path} ${res.status} ${text.slice(0, 200)}`, retry: res.status === 429 || res.status >= 500 };
    }
    return { error: null, retry: false };
  } catch (e) {
    return { error: `${path} ${e instanceof Error ? e.message : String(e)}`, retry: true };
  }
}

// One retry on a timeout, a rate limit or a server error, so a blip does not lose a trace.
async function post(path: string, body: unknown): Promise<string | null> {
  const first = await postOnce(path, body);
  if (!first.retry) return first.error;
  await new Promise((r) => setTimeout(r, 400));
  return (await postOnce(path, body)).error;
}

// Runs the tasks a few at a time so a run with many steps does not open dozens of sockets at once.
async function pooled<T>(tasks: (() => Promise<T>)[], size = 8): Promise<T[]> {
  const out: T[] = new Array(tasks.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, tasks.length) }, async () => {
      while (next < tasks.length) {
        const i = next++;
        out[i] = await tasks[i]();
      }
    }),
  );
  return out;
}

export interface AgentTrace {
  agentId: string;
  agentName: string;
  model: string;
  input: string;
  output: string;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  steps: Step[];
  metadata?: Record<string, unknown>;
}

export interface SendResult {
  // Traces PRISM accepted.
  sent: number;
  errors: string[];
}

const SPAN_TYPE: Record<Step["kind"], string> = {
  llm: "llm",
  tool: "tool",
  check: "tool",
  decision: "chain",
};

// What a non-model step ran on, so PRISM does not show it as a model call.
const STEP_MODEL: Record<Exclude<Step["kind"], "llm">, string> = {
  tool: "tool",
  check: "rules-v1",
  decision: "rules-v1",
};

// Sends the agent's trace and spans, then one trace per step.
export async function sendAgentTrace(runId: string, t: AgentTrace): Promise<SendResult> {
  if (!prismEnabled()) return { sent: 0, errors: [] };
  const project_id = process.env.PRISMTRACE_PROJECT_ID!;
  const trace_id = `${runId}-${t.agentId}`;
  const errors: string[] = [];
  let sent = 0;
  const failed = t.steps.filter((s) => s.status === "error").length;

  const traceErr = await post("/api/traces", {
    project_id,
    trace_id,
    session_id: runId,
    agent_id: t.agentId,
    agent_name: t.agentName,
    model: t.model,
    input_messages: [{ role: "user", content: t.input || t.agentName }],
    output_message: t.output || "(no output)",
    latency_ms: t.latencyMs,
    token_count_input: t.inputTokens,
    token_count_output: t.outputTokens,
    metadata: { ...(t.metadata ?? {}), level: "agent", step_count: t.steps.length, failed_steps: failed },
  });
  if (traceErr) errors.push(traceErr);
  else sent++;

  const jobs: (() => Promise<string | null>)[] = [];

  if (t.steps.length) {
    jobs.push(async () => {
      const spanErr = await post("/api/spans/ingest", {
        trace_id,
        project_id,
        session_id: runId,
        spans: t.steps.map((s) => ({
          span_id: s.id,
          name: s.name,
          span_type: SPAN_TYPE[s.kind],
          start_time: s.startedAt,
          end_time: s.endedAt,
          duration_ms: s.durationMs,
          status: s.status,
          input_text: s.input.slice(0, 8000),
          output_text: s.output.slice(0, 8000),
          model: s.kind === "llm" ? t.model : undefined,
        })),
      });
      // Spans are detail on a trace that already arrived, so they are not counted as sent.
      return spanErr;
    });
  }

  if (stepTracesEnabled()) {
    t.steps.forEach((s, i) => {
      jobs.push(async () => {
        const err = await post("/api/traces", {
          project_id,
          trace_id: s.id,
          session_id: runId,
          agent_id: t.agentId,
          agent_name: t.agentName,
          model: s.kind === "llm" ? t.model : STEP_MODEL[s.kind],
          input_messages: [{ role: "user", content: (s.input || s.name).slice(0, 8000) }],
          output_message: (s.output || "(no output)").slice(0, 8000),
          latency_ms: s.durationMs,
          // Token totals are on the agent trace. Repeating them here would double the cost.
          token_count_input: 0,
          token_count_output: 0,
          metadata: {
            ...(t.metadata ?? {}),
            level: "step",
            parent_trace_id: trace_id,
            step_index: i + 1,
            step_kind: s.kind,
            step_name: s.name,
            step_status: s.status,
            started_at: s.startedAt,
          },
        });
        if (!err) sent++;
        return err;
      });
    });
  }

  for (const e of await pooled(jobs)) if (e) errors.push(e);
  return { sent, errors };
}
