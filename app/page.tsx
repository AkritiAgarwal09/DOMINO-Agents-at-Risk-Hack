"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import "./landing.css";

// Resting angles for a row of dominoes that falls against one that holds.
// Tile width equals the gap and height is 4.364 widths; each angle is where
// the tile's top corner meets the face of the one after it.
const FALLEN = [50, 44.3, 36, 25.5, 13];
const STANDING = 4;

// "list" is every check in the group, by the name it has in the evidence packet.
const GROUPS: { pips: 4 | 5 | 6; title: string; how: string; checks: string; list: string[] }[] = [
  {
    pips: 4,
    title: "The document",
    how: "Fixed rules in code",
    checks: "Line arithmetic, totals, required fields and the invoice date.",
    list: ["Line item arithmetic", "Totals add up", "Required fields present", "Invoice date"],
  },
  {
    pips: 6,
    title: "The lender's records",
    how: "Fixed rules in code",
    checks: "The borrower, the job site, whether it was already funded, and the purchase order when one is on file.",
    list: ["Purchase order on file", "Supplier matches the purchase order", "Amount within the purchase order", "Billed to the borrower", "Job site matches the loan file", "Not already funded"],
  },
  {
    pips: 5,
    title: "The supplier",
    how: "AI agent with web search",
    checks: "It exists, the address and phone match independent sources, it sells these materials, and the payment details are its own.",
    list: ["Supplier exists", "Address matches", "Phone matches independent source", "Sells these materials", "Contact and payment details"],
  },
  {
    pips: 5,
    title: "The project",
    how: "AI agent with building permits and web search",
    checks: "It exists, the parties match, the delivery goes to the job site, and the materials and timing fit.",
    list: ["Project exists", "Parties match", "Delivery address matches job site", "Materials fit the project", "Timing fits the project"],
  },
];

// Who pays out on a materials invoice, and what a fake one costs each of them.
const AUDIENCE = [
  { who: "Construction lenders", team: "Credit team", why: "You advance money against a subcontractor's materials invoice. If the invoice is fake, the advance is never repaid." },
  { who: "Trade credit insurers", team: "Underwriting and claims", why: "You cover the receivable. A fake invoice turns into a claim on a debt that never existed." },
  { who: "Sureties", team: "Claims", why: "You pay suppliers under a payment bond. The invoice is the proof that materials were supplied to the job." },
  { who: "Builder's risk carriers", team: "Claims", why: "You pay for materials lost or damaged on site. The invoice is the proof of what was there and what it cost." },
];

const PIPS: Record<4 | 5 | 6, number[]> = { 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };

const VERDICTS = [
  { label: "Approve funding", tone: "text-emerald-400", rule: "Every check passed and both agents finished." },
  { label: "Hold for review", tone: "text-amber-400", rule: "Nothing failed, but something is flagged or could not be confirmed." },
  { label: "Do not fund", tone: "text-rose-400", rule: "At least one check failed against independent evidence." },
];

const PROMISES = [
  { title: "The invoice is never trusted", body: "It comes from the party who gains if it is approved. Instructions written inside it are ignored, and what it says is a claim to test." },
  { title: "Evidence it actually retrieved", body: "A check can only cite a page the agent pulled during that run. A pass with no source behind it becomes a flag for a person." },
  { title: "Rules decide, not the model", body: "The recommendation and the risk score come from fixed rules. Missing evidence is never counted as a pass." },
  { title: "Every step on the record", body: "Each agent and each step it took is traced in PRISM by Block Convey, so a result can be audited later." },
];

// Calls onEnter once for each element as it scrolls into view.
function watchEntering(els: Element[], onEnter: (el: Element) => void) {
  let pending = els;
  const check = () => {
    const line = window.innerHeight * 0.92;
    pending = pending.filter((el) => {
      if (el.getBoundingClientRect().top > line) return true;
      onEnter(el);
      return false;
    });
    if (!pending.length) stop();
  };
  const stop = () => {
    window.removeEventListener("scroll", check);
    window.removeEventListener("resize", check);
  };
  window.addEventListener("scroll", check, { passive: true });
  window.addEventListener("resize", check);
  const first = requestAnimationFrame(check);
  return () => {
    cancelAnimationFrame(first);
    stop();
  };
}

function CountUp({ to }: { to: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const STEPS = 40;
    let timer: ReturnType<typeof setInterval> | undefined;
    const stop = watchEntering([ref.current], () => {
      let i = 0;
      timer = setInterval(() => {
        i++;
        setN(Math.round(to * (1 - Math.pow(1 - i / STEPS, 3))));
        if (i >= STEPS) clearInterval(timer);
      }, 32);
    });
    return () => {
      stop();
      clearInterval(timer);
    };
  }, [to]);
  return <span ref={ref}>{n}</span>;
}

function Logo() {
  return (
    <span className="grid h-9 w-6 grid-rows-2 place-items-center rounded-md bg-gradient-to-b from-sky-300 to-indigo-400 shadow-lg shadow-sky-500/40">
      <i className="h-1.5 w-1.5 rounded-full bg-slate-950" />
      <i className="h-1.5 w-1.5 rounded-full bg-slate-950" />
    </span>
  );
}

function DemoButton({ children, className = "" }: { children: string; className?: string }) {
  return (
    <Link href="/demo" className={`cta-big inline-flex items-center gap-3 rounded-full font-semibold text-slate-950 ${className}`}>
      {children}
      <span className="arrow" aria-hidden>
        →
      </span>
    </Link>
  );
}

const spotlight = (e: MouseEvent<HTMLElement>) => {
  const r = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty("--mx", `${e.clientX - r.left}px`);
  e.currentTarget.style.setProperty("--my", `${e.clientY - r.top}px`);
};

export default function Landing() {
  useEffect(() => watchEntering([...document.querySelectorAll("[data-reveal]")], (el) => el.classList.add("in")), []);

  const delay = (ms: number) => ({ "--rd": `${ms}ms` }) as CSSProperties;

  return (
    <div className="landing">
      <div className="backdrop" />
      <div className="aurora" aria-hidden>
        <span />
        <span />
        <span />
      </div>

      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-6">
        <Link href="/" className="flex items-center gap-3">
          <Logo />
          <span className="text-xl font-semibold tracking-tight text-white">Domino</span>
        </Link>
        <Link href="/demo" className="rounded-full border border-white/15 bg-white/5 px-4 py-2 text-sm text-slate-200 transition hover:border-sky-300/60 hover:bg-white/10">
          See the demo
        </Link>
      </header>

      <main>
        {/* Hero */}
        <section className="mx-auto max-w-6xl px-6 pt-14 pb-24 text-center sm:pt-20">
          <p className="rise inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-1.5 text-sm text-slate-300">
            <span className="live-dot text-sky-400" />
            Invoice verification for construction lenders and insurers
          </p>

          <h1 className="display mx-auto mt-8 text-white">
            <span className="word" style={{ animationDelay: "0.05s" }}>One</span>{" "}
            <span className="word fall-text" style={{ animationDelay: "0.15s" }}>fake</span>{" "}
            <span className="word fall-text" style={{ animationDelay: "0.25s" }}>invoice</span>{" "}
            <span className="word" style={{ animationDelay: "0.35s" }}>topples</span>{" "}
            <span className="word" style={{ animationDelay: "0.45s" }}>everything</span>{" "}
            <span className="word" style={{ animationDelay: "0.55s" }}>behind</span>{" "}
            <span className="word" style={{ animationDelay: "0.65s" }}>it.</span>
            <br />
            <span className="word sheen-text" style={{ animationDelay: "0.95s" }}>Domino stops the first tile.</span>
          </h1>

          <p className="rise mx-auto mt-8 max-w-2xl text-lg leading-relaxed text-slate-300" style={{ animationDelay: "1.2s" }}>
            Domino checks a construction materials invoice before anyone pays out on it. It verifies the supplier, the project, the lender&apos;s records and
            the arithmetic, then returns a recommendation, a risk score and the evidence behind every check.
          </p>

          <div className="rise mt-10 flex flex-wrap items-center justify-center gap-4" style={{ animationDelay: "1.4s" }}>
            <DemoButton className="px-7 py-3.5 text-base">See the live demo</DemoButton>
            <a href="#checks" className="rounded-full px-5 py-3.5 text-base text-slate-300 transition hover:text-white">
              What it checks
            </a>
          </div>

          {/* The chain: fraud falls, Domino holds, the capital behind it stays up. */}
          <div className="rise mt-20" style={{ animationDelay: "1.6s" }} aria-hidden>
            <div className="chain">
              <div className="chain-group">
                <div className="chain-tiles">
                  {FALLEN.map((a, i) => (
                    <span key={i} className="tile fall" style={{ "--a": `${a}deg`, "--d": `${i * 0.13}s` } as CSSProperties} />
                  ))}
                </div>
                <span className="chain-label text-rose-300 uppercase">Fraud in motion</span>
              </div>
              <div className="chain-group narrow">
                <div className="chain-tiles">
                  <span className="tile guard" />
                </div>
                <span className="chain-label text-sky-300 uppercase">Domino</span>
              </div>
              <div className="chain-group">
                <div className="chain-tiles">
                  {Array.from({ length: STANDING }, (_, i) => (
                    <span key={i} className="tile stand" />
                  ))}
                </div>
                <span className="chain-label text-slate-300 uppercase">Your capital</span>
              </div>
            </div>
          </div>
        </section>

        {/* Numbers */}
        <section className="border-y border-white/10 bg-white/[0.02]">
          <div className="mx-auto grid max-w-6xl grid-cols-1 gap-10 px-6 py-14 text-center sm:grid-cols-3">
            {[
              { n: 20, label: "checks on every invoice" },
              { n: 2, label: "AI agents hunting for independent evidence" },
              { n: 0, label: "decisions left to the model" },
            ].map((s, i) => (
              <div key={s.label} data-reveal style={delay(i * 120)}>
                <p className="bg-gradient-to-b from-white to-sky-300 bg-clip-text text-6xl font-semibold tracking-tight text-transparent tabular-nums sm:text-7xl">
                  <CountUp to={s.n} />
                </p>
                <p className="mt-3 text-slate-400">{s.label}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Who it is for */}
        <section className="mx-auto max-w-6xl px-6 pt-28">
          <div data-reveal className="mx-auto max-w-3xl text-center">
            <h2 className="text-4xl font-semibold tracking-tight text-white sm:text-5xl">Built for whoever pays on the invoice.</h2>
            <p className="mt-5 text-lg text-slate-400">
              When a materials invoice is fake, the money paid out on it is gone. Today the check is a phone call to the number printed on the invoice, and the
              person who made the invoice chose that number.
            </p>
          </div>

          <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {AUDIENCE.map((a, i) => (
              <div key={a.who} data-reveal style={delay(i * 110)} onMouseMove={spotlight} className="domino-card px-6 py-8">
                <p className="text-xs font-medium tracking-[0.18em] text-rose-300 uppercase">{a.team}</p>
                <h3 className="mt-3 text-2xl font-semibold tracking-tight text-white">{a.who}</h3>
                <p className="mt-4 leading-relaxed text-slate-400">{a.why}</p>
              </div>
            ))}
          </div>
        </section>

        {/* What it checks */}
        <section id="checks" className="mx-auto max-w-6xl scroll-mt-10 px-6 py-28">
          <div data-reveal className="mx-auto max-w-2xl text-center">
            <h2 className="text-4xl font-semibold tracking-tight text-white sm:text-5xl">Four tiles. Twenty checks.</h2>
            <p className="mt-5 text-lg text-slate-400">
              Each tile is a group of checks, and the pips are how many it runs. Two groups are plain code. Two are agents that go and find evidence the invoice
              did not supply. Point at a tile to see every check in it.
            </p>
          </div>

          <div className="mt-16 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {GROUPS.map((g, i) => (
              <article key={g.title} data-reveal style={delay(i * 110)} onMouseMove={spotlight} tabIndex={0} className="domino-card has-list flex flex-col">
                <div className="grid place-items-center px-6 py-10">
                  <div className="pips" aria-label={`${g.pips} checks`}>
                    {Array.from({ length: 9 }, (_, cell) => (
                      <i key={cell} data-on={PIPS[g.pips].includes(cell)} style={{ "--i": cell } as CSSProperties} />
                    ))}
                  </div>
                </div>
                <div className="domino-bar" />
                <div className="flex flex-1 flex-col px-6 py-7">
                  <p className="text-xs font-medium tracking-[0.18em] text-sky-300 uppercase">{g.how}</p>
                  <h3 className="mt-3 text-2xl font-semibold tracking-tight text-white">{g.title}</h3>
                  <p className="mt-3 leading-relaxed text-slate-400">{g.checks}</p>
                </div>
                <div className="checklist">
                  <p className="text-xs font-medium tracking-[0.18em] text-sky-300 uppercase">
                    {g.title} · {g.list.length} checks
                  </p>
                  <ol className="mt-5 space-y-3">
                    {g.list.map((name, n) => (
                      <li key={name} style={{ "--n": n } as CSSProperties}>
                        <i aria-hidden />
                        {name}
                      </li>
                    ))}
                  </ol>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* The decision */}
        <section className="mx-auto max-w-6xl px-6 pb-28">
          <div data-reveal className="mx-auto max-w-2xl text-center">
            <h2 className="text-4xl font-semibold tracking-tight text-white sm:text-5xl">One of three answers.</h2>
            <p className="mt-5 text-lg text-slate-400">Domino recommends. A person on the credit or claims team decides, and it never moves money.</p>
          </div>

          <div className="mt-14 grid gap-6 md:grid-cols-3">
            {VERDICTS.map((v, i) => (
              <div key={v.label} data-reveal style={delay(i * 120)} className="verdict-card panel rounded-3xl px-8 py-12 text-center">
                <span className={`verdict inline-block px-5 py-2.5 text-lg ${v.tone}`}>{v.label}</span>
                <p className="mt-8 leading-relaxed text-slate-300">{v.rule}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Why it can be trusted */}
        <section className="mx-auto max-w-6xl px-6 pb-28">
          <div className="grid gap-x-12 gap-y-10 sm:grid-cols-2">
            {PROMISES.map((p, i) => (
              <div key={p.title} data-reveal style={delay((i % 2) * 120)} className="border-t border-white/10 pt-6">
                <h3 className="text-xl font-semibold tracking-tight text-white">{p.title}</h3>
                <p className="mt-3 leading-relaxed text-slate-400">{p.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* To the demo */}
        <section className="px-6 pb-32">
          <div data-reveal onMouseMove={spotlight} className="domino-card mx-auto max-w-4xl px-8 py-20 text-center">
            <h2 className="text-4xl font-semibold tracking-tight text-white sm:text-6xl">Watch it catch one.</h2>
            <p className="mx-auto mt-5 max-w-xl text-lg text-slate-300">
              Run a real invoice and a fake one. The agents work live on screen, and you get the evidence packet at the end.
            </p>
            <div className="mt-10">
              <DemoButton className="px-10 py-5 text-lg">Open the live demo</DemoButton>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/10 px-6 py-8 text-center text-sm text-slate-500">Domino. Built at Agents of Risk, Brooklyn.</footer>
    </div>
  );
}
