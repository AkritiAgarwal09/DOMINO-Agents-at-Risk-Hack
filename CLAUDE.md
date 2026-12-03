# Agents of Risk — Insurance AI Build & Pitch

Hackathon project. Thursday, December 3, 2026, Fabrik DUMBO, Brooklyn.
Rules below are taken from the Hacker Hub:
https://script.google.com/macros/s/AKfycbzy9xMtmIylVwtI8MTObMpMNMw0lNVFeusk2l2sF48YylLlhKBZ3nmTaOTnpShYpLeKsg/exec

## Timeline (ET)

- 5:00 PM kickoff and sponsor talks (Block Convey, Tavily, Merget)
- 5:30 PM build starts
- Submissions close automatically. The hub says 8:00 PM in most places and
  7:30 PM in the submission guide. Treat **7:30 PM** as the deadline until the
  live countdown on the hub says otherwise.
- Finalist pitches after the deadline: 3-minute pitch + 1 minute of Q&A.

## Hard requirements (a submission without these does not qualify)

1. **PRISM by Block Convey** — trace the agent, run "Test your AI", fix at least
   one failure and re-test. Keep the before/after.
2. **Merget** — repo connected, PRs merged through the Merget queue.
3. **Working agent on a public https address.** Live demo, not slides or a mockup.
4. **Social post** on LinkedIn (or another network) with a photo of the team at
   the event. "No post, no participation." Judges check the link.
5. One submission per team, team of up to 4, every member signed in with their
   Luma email.

Set up PRISM and Merget before writing code. Setup steps and sponsor codes are
in the hub's Guides tab, which needs a sign-in.

## What the build must be

A working AI agent for one insurance workflow:
claims intake, underwriting, policy & document review, member support,
fraud signals, or another insurance workflow.

## Judging

Each judge scores every criterion 1 to 5. Default weights are 25% each, total
out of 100, averaged across judges. Organizers can change the weights.

| Criterion | What judges want |
| --- | --- |
| Insurance problem | A real workflow that carriers, MGAs or brokers would pay to fix. Specific beats generic. |
| Working agent | A live demo of the agent doing the job end to end. |
| Proven reliability | PRISM traces and before-and-after tests showing where it broke and that the fix worked. |
| Path to buyers | Who buys it, why now, and what it would take to get into production. |

Scale: 1 = weak or generic, 3 = real but shallow or partly working, 5 = it did the job.

Tie-breaker (not added to the total): the agent judges would trust most in
front of a real policyholder. "A demo that can prove it works beats one that
got lucky."

## Prizes

- 1st: $500 + PRISM Scale 3 months + ElevenLabs Pro 3 months per member
- 2nd: PRISM Scale 3 months
- 3rd: PRISM Growth 3 months
- Best Project Built with ElevenLabs: only teams that tick ElevenLabs
- Best Use of Merget: $500, chosen by Ved Kulkarni (Merget founder)

Sponsor tools: PRISM (required), Merget (required), ElevenLabs, Tavily, Clerk.

## Submission form fields

- Project name
- One-line description (what the agent does and for whom)
- Demo link (public https, the one shown in the pitch)
- Repo link
- Social post link with team photo (required)
- How we used PRISM (required): what we traced, what Test your AI found, what we fixed
- How we used Merget (required): repo connected, PRs merged through the queue, MCP
- Sponsor tools used
- Optional: more detail, PRISM agent_id or trace link, backup video

## How to work in this repo

- Scope everything to the deadline. A narrow agent that works end to end beats
  a broad one that half works.
- Every change lands through a pull request merged by the Merget queue, never a
  direct push to `main`. The PR history is part of the submission.
- Instrument the agent with PRISM from the first commit, so traces exist for
  the before/after story.
- Keep a short running log of PRISM failures found and the fix for each. It
  feeds the submission form and the pitch.
- Keep the deployed demo URL working at all times once it is live.
- Commits are authored as Dylan Slade <dylan.slade@icloud.com>.
