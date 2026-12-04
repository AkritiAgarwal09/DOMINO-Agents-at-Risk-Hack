// The model client the agents share.
//
// With ANTHROPIC_API_KEY set, calls go straight to Anthropic on MODEL.
// Without it, calls go through PRISM's model proxy on PRISM's own Anthropic
// key, which serves Haiku models only. The proxy records every model call in
// PRISM and runs the project's guardrails on it, on top of the traces
// lib/prism.ts sends.
// Docs: https://blockconvey.com/docs (Zero-Code Proxy).
import Anthropic from "@anthropic-ai/sdk";

const PRISM_HOST = process.env.PRISMTRACE_HOST || "https://api.prism.blockconvey.com";

export const viaPrismProxy = !process.env.ANTHROPIC_API_KEY && Boolean(process.env.PRISMTRACE_API_KEY);

export const MODEL = process.env.ANTHROPIC_MODEL || (viaPrismProxy ? "claude-haiku-5-5" : "claude-opus-5-5");

let _client: Anthropic | null = null;

export function anthropic(): Anthropic {
  if (_client) return _client;
  _client = viaPrismProxy
    ? new Anthropic({
        apiKey: null,
        baseURL: `${PRISM_HOST}/proxy/anthropic`,
        // No provider key is sent, so the proxy uses PRISM's.
        defaultHeaders: { "X-PRISMtrace-Key": process.env.PRISMTRACE_API_KEY!, authorization: null },
      })
    : new Anthropic();
  return _client;
}
