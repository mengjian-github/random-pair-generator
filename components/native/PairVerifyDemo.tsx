"use client";

import { useState } from "react";
import { generatePairs, parseNames } from "../../lib/pair-engine";
import { ALGORITHM_EXAMPLE } from "../../lib/algorithm-example";

/**
 * Compact public sample for /random-pairing-algorithm/: runs the published fixed-seed draw
 * with the site's real engine, right in the visitor's browser, and compares
 * every pair with the table printed on the page. No private data, no upload.
 */
export function PairVerifyDemo({ expected }: { expected: string[][] }) {
  const [checks, setChecks] = useState<{ round: number; match: boolean }[] | null>(null);
  const [verdict, setVerdict] = useState<string>("");

  const run = () => {
    const res = generatePairs(parseNames(ALGORITHM_EXAMPLE.roster), [], [], {
      mode: "oneList",
      rounds: ALGORITHM_EXAMPLE.rounds,
      keepApart: [],
      lockedPairs: [],
      allowByes: true,
      noRepeatPairings: true,
      seed: ALGORITHM_EXAMPLE.seed,
    });
    const got = (res.rounds ?? []).map((r) => r.map((p) => `${p.a} & ${p.b}`));
    const next = expected.map((exp, i) => ({
      round: i + 1,
      match: JSON.stringify(exp) === JSON.stringify(got[i] ?? []),
    }));
    setChecks(next);
    const total = expected.reduce((n, r) => n + r.length, 0);
    setVerdict(
      next.every((c) => c.match)
        ? `Match: all ${total} pairs are identical to the published table, recomputed live in your browser from seed ${ALGORITHM_EXAMPLE.seed}.`
        : "Mismatch: the live draw differs from the published table. Please report it through the contact form."
    );
  };

  return (
    <div className="pr-card" data-product-demo="public-sample">
      <button
        type="button"
        className="btn btn--primary"
        data-demo-sample
        data-demo-run
        onClick={run}
      >
        Run this exact draw in your browser
      </button>
      <div data-demo-result aria-live="polite">
        {verdict ? <p className="prose">{verdict}</p> : null}
        {checks ? (
          <ul className="prose">
            {checks.map((c) => (
              <li key={c.round}>
                Round {c.round}: {c.match ? "every pair matches the table" : "differs from the table"}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}
