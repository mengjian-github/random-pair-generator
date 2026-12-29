"use client";

// A reproducible worked example for the pair generator: fixed inputs, fixed
// seed, so the pairs shown here are exactly what "Load this example" produces.
import { generatePairs, parseNames, parseRuleLines } from "@/lib/pair-engine";
import { uiStringsFor } from "@/lib/ui-strings";
import type { PairResult } from "@/lib/pair-engine";

const EXAMPLE_ROSTER = "Ada\nBen\nCara\nDan\nEve\nFinn";
const EXAMPLE_KEEP_APART = "Ada – Finn";
const EXAMPLE_ROUNDS = 3;
const EXAMPLE_SEED = 812864;

function computeExample(): PairResult | null {
  try {
    const next = generatePairs(parseNames(EXAMPLE_ROSTER), [], [], {
      mode: "oneList",
      rounds: EXAMPLE_ROUNDS,
      keepApart: parseRuleLines(EXAMPLE_KEEP_APART),
      lockedPairs: [],
      allowByes: true,
      noRepeatPairings: true,
      seed: EXAMPLE_SEED,
    });
    return next.pairs.length ? next : null;
  } catch {
    return null;
  }
}

export default function PairExampleLoader() {
  const t = uiStringsFor("en");
  const example = computeExample();
  if (!example) return null;

  function load() {
    window.dispatchEvent(
      new CustomEvent("pg-load-example", {
        detail: { roster: EXAMPLE_ROSTER, exclusions: EXAMPLE_KEEP_APART, rounds: EXAMPLE_ROUNDS, seed: EXAMPLE_SEED },
      }),
    );
    document.getElementById("tool")?.scrollIntoView({ block: "start", behavior: "smooth" });
  }

  return (
    <section className="home-section pg-example" aria-labelledby="pg-example-title">
      <div className="pg-example__grid">
        <div className="pg-example__panel">
          <h2 id="pg-example-title" className="text-title">{t.workedTitle}</h2>
          <p className="pg-example__intro">{t.workedIntro}</p>
          <div className="pg-example__cols">
            <div>
              <h3>{t.workedInputsLabel}</h3>
              <pre className="pg-example__pre">{EXAMPLE_ROSTER.split("\n").join(", ")}</pre>
              <p className="pg-example__rule">
                {t.exclusionsLabel.split(" (")[0]}: {EXAMPLE_KEEP_APART} · {t.roundsWord}: {EXAMPLE_ROUNDS}
              </p>
            </div>
            <div>
              <h3>{t.workedOutputLabel}</h3>
              <ol className="pg-example__rounds">
                {example.rounds.map((round, r) => (
                  <li key={r}>
                    <strong>{t.roundHeading.replace("{n}", String(r + 1))}:</strong>{" "}
                    {round
                      .map((p) => (p.b ? `${p.a} & ${p.b}` : `${p.a} (${t.byeWord})`))
                      .join(" · ")}
                  </li>
                ))}
              </ol>
            </div>
          </div>
          <button type="button" className="pg-example__load" data-demo-load-example onClick={load}>
            {t.workedLoad}
          </button>
        </div>
      </div>
    </section>
  );
}
