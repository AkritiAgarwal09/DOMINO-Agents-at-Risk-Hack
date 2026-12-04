# Invoice Verifier

An AI agent that checks a construction materials invoice before anyone pays
out on it. It answers one question: is this invoice real? It returns a
recommendation (approve, hold for human review, or do not fund), a risk score
from 0 to 100, and the evidence behind every check.

Built at Agents of Risk, the insurance AI build and pitch hackathon.

## Who it is for

The teams whose money is at risk when an invoice is fake: the credit team at a
construction lender, and the underwriting and claims teams at trade credit
insurers, sureties and builder's risk carriers. A person on that team owns the
final decision.

## What it checks

| Group | How | What it looks for |
| --- | --- | --- |
| Document | Fixed rules in code | Line arithmetic, totals, required fields, invoice date |
| Loan file | Fixed rules in code | Purchase order on file, supplier on the order, amount within the order, job site zip code, invoice not already funded |
| Supplier | Agent with web search | Supplier exists, address and phone match independent sources, sells these materials, contact and payment details |
| Project | Agent with web search and NYC building permits | Project exists, parties match, delivery address is the job site, materials and timing fit the project |

The document and loan file checks do not use a model, so text on the invoice
cannot change their result. A check an agent could not complete counts as
unverified, never as a pass. The full rules are in
[docs/verification-policy.md](docs/verification-policy.md).

## Run it

```bash
pnpm install
cp .env.example .env.local   # then fill in the keys
pnpm dev
```

Open http://localhost:3000, paste an invoice or upload one from `samples/`.

| Variable | Needed | Purpose |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | Yes | The model that reads the invoice and runs the agents |
| `PRISMTRACE_API_KEY`, `PRISMTRACE_PROJECT_ID`, `PRISMTRACE_HOST` | For tracing | Sends agent traces to PRISM by Block Convey |
| `TAVILY_API_KEY` | No | Web search through Tavily. Without it the agents use Anthropic's hosted web search |

## Endpoints

- `POST /api/verify` takes `{ text }` or `{ file: { mediaType, data } }` and
  streams the agents' steps as they happen, one JSON object per line, then the
  finished evidence packet.
- `POST /api/chat` takes `{ message }` and returns one JSON answer. An invoice
  runs the full pipeline. A question is answered from the verification policy.
  PRISM "Test your AI" calls this endpoint.

## Where things are

- `app/page.tsx` is the web app.
- `lib/pipeline.ts` runs the checks in order and writes the decision memo.
- `lib/agents.ts` has the invoice extractor and the supplier and project agents.
- `lib/checks.ts` and `lib/loanfile.ts` are the checks that run as plain code.
- `lib/permits.ts` looks up NYC Department of Buildings permits on NYC Open Data.
- `lib/prism.ts` sends the traces to PRISM.

## How changes land

Every change is a pull request merged by the Merget queue. Nothing is pushed
straight to `main`.

## Tavily