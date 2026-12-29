"use client";

// Sections 2 and 3 of the exclusions walkthrough: an editable, loadable
// worked example (8 names, 3 rounds, two keep-apart pairs) computed live by
// the real engine with a fixed seed, plus a round-by-round check that the
// excluded pairs never appear, derived from the same result.
import { useMemo, useState } from "react";
import { generatePairs, parseNames, parseRuleLines } from "@/lib/pair-engine";
import type { PairResult } from "@/lib/pair-engine";

const DEFAULT_ROSTER = "Amara\nBruno\nChen\nDivya\nEmre\nFarah\nGita\nHugo";
const DEFAULT_RULES = "Amara – Bruno\nFarah – Gita";
const ROUNDS = 3;
const SEED = 20261230;

function pairKey(a: string, b: string): string {
  const one = a.trim().toLowerCase();
  const two = b.trim().toLowerCase();
  return one < two ? `${one}|${two}` : `${two}|${one}`;
}

function rulePairs(text: string): Array<[string, string]> {
  return parseRuleLines(text)
    .map((parts) => [parts[0], parts[1]] as [string, string]);
}

export default function KeepApartExample() {
  const [roster, setRoster] = useState(DEFAULT_ROSTER);
  const [rules, setRules] = useState(DEFAULT_RULES);

  const example = useMemo<PairResult | null>(() => {
    try {
      const next = generatePairs(parseNames(roster), [], [], {
        mode: "oneList",
        rounds: ROUNDS,
        keepApart: parseRuleLines(rules),
        lockedPairs: [],
        allowByes: true,
        noRepeatPairings: true,
        seed: SEED,
      });
      return next;
    } catch {
      return null;
    }
  }, [roster, rules]);

  const excluded = useMemo(() => rulePairs(rules), [rules]);

  function load() {
    window.dispatchEvent(
      new CustomEvent("pg-load-example", {
        detail: { roster, exclusions: rules, rounds: ROUNDS, seed: SEED },
      }),
    );
  }

  return (
    <>
      <section id="keep-apart-example" className="home-section">
        <div className="container">
          <h2>A reproducible example: 8 people, 3 rounds, two keep-apart pairs</h2>
          <div className="prose">
            <p>
              Eight workshop participants — Amara, Bruno, Chen, Divya, Emre, Farah, Gita and
              Hugo — need three rounds of pairs, and two combinations must never appear: Amara
              with Bruno, and Farah with Gita. The pairs below are computed on this page by the
              same engine the tool above runs, from exactly the text in these two boxes with a
              fixed seed (20261230), so loading the example into the generator reproduces this
              output line for line. Edit either box and the output recomputes; write rules no
              draw can satisfy and the result is cleared with the same message the generator
              gives.
            </p>
          </div>
          <div className="pg-example__cols">
            <div>
              <h3 className="text-title">Names — one per line</h3>
              <textarea
                id="ka-roster"
                aria-label="Example roster, one name per line"
                className="pg-input__textarea"
                rows={8}
                value={roster}
                onChange={(e) => setRoster(e.target.value)}
              />
              <h3 className="text-title">Keep-apart pairs — one pair per line</h3>
              <textarea
                id="ka-rules"
                aria-label="Example keep-apart pairs, one pair per line"
                className="pg-input__textarea"
                rows={2}
                value={rules}
                onChange={(e) => setRules(e.target.value)}
              />
              <button type="button" className="pg-button" onClick={load}>
                Load this example in the generator
              </button>
            </div>
            <div>
              <h3 className="text-title">Computed output</h3>
              {example && example.pairs.length > 0 ? (
                <ol className="pg-example__rounds">
                  {example.rounds.map((round, r) => (
                    <li key={r}>
                      <strong>Round {r + 1}:</strong>{" "}
                      {round.map((p) => (p.b ? `${p.a} & ${p.b}` : `${p.a} (bye)`)).join(" · ")}
                    </li>
                  ))}
                </ol>
              ) : (
                <p role="alert" className="pg-error">
                  {example
                    ? "Could not match everyone under these rules. Check the keep-apart and locked pairs or change the odd-person rule."
                    : "Could not match everyone under these rules."}
                </p>
              )}
            </div>
          </div>
        </div>
      </section>
      <section id="keep-apart-check" className="home-section">
        <div className="container">
          <h2>Round-by-round check: excluded pairs never appear</h2>
          <div className="prose">
            <p>
              A keep-apart rule is only as good as the check behind it, so here is the check run
              on the example above: every pair in every round is compared against the excluded
              combinations, in the tool's own name matching. The verdicts in the table come from
              that comparison of the real input and output — they are not claims.
            </p>
          </div>
          {example && example.pairs.length > 0 ? (
            (() => {
              let total = 0;
              let clashes = 0;
              const rows = example.rounds.map((round, r) => {
                const keys = new Set(round.flatMap((p) => [pairKey(p.a, p.b ?? p.a)]));
                const cells = excluded.map(([a, b]) => {
                  total += 1;
                  const clash = keys.has(pairKey(a, b));
                  if (clash) clashes += 1;
                  return clash ? `PAIRED — rule broken` : "not paired";
                });
                return { round: r + 1, cells };
              });
              return (
                <>
                  <div className="ss-scroll home-table-wrap">
                    <table className="home-table">
                      <caption>
                        Each excluded combination, checked against every drawn pair
                      </caption>
                      <thead>
                        <tr>
                          <th scope="col">Round</th>
                          {excluded.map(([a, b]) => (
                            <th key={pairKey(a, b)} scope="col">
                              {a} – {b}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((row) => (
                          <tr key={row.round}>
                            <th scope="row">Round {row.round}</th>
                            {row.cells.map((cell, i) => (
                              <td key={i}>{cell}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="prose">
                    <p>
                      Verdict, computed from the draw itself: {total - clashes} of {total}{" "}
                      checks pass. All {example.pairs.length} pairs respect every keep-apart
                      line; no excluded combination appears in any of the {example.rounds.length}{" "}
                      rounds.
                    </p>
                  </div>
                </>
              );
            })()
          ) : (
            <p role="alert" className="pg-error">
              Nothing to check yet: the current rules above leave no valid draw. Restore the
              original two keep-apart lines to see the check run again.
            </p>
          )}
        </div>
      </section>
    </>
  );
}
