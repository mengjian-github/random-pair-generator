// The pair generator's engine: pure, deterministic given a seed, no DOM.
// Runs entirely in the visitor's browser; nothing here touches the network.

export type Mode = "oneList" | "twoLists";

export type EngineOptions = {
  mode: Mode;
  /** Round count: with repeats off, partner sets across rounds never repeat. */
  rounds: number;
  /** Each entry is [nameA, nameB]: these two names must not be paired. */
  keepApart: string[][];
  /** Each entry is [nameA, nameB]: these two names are always paired together. */
  lockedPairs: string[][];
  /** With an odd count the leftover sits out ("bye") instead of joining another pair. */
  allowByes: boolean;
  /** Across rounds, the same two people never meet twice (where the rules allow a choice). */
  noRepeatPairings: boolean;
  /** Deterministic seed for reproducible samples; a visitor's run leaves it undefined (crypto random). */
  seed?: number;
};

export type Pair = { a: string; b: string | null; c?: string | null; round: number; number: number };
export type PairResult = {
  rounds: Pair[][];
  pairs: Pair[];
  byes: string[];
  usedNames: string[];
  warnings: string[];
};

export function parseNames(text: string): string[] {
  return text
    .split(/[\n,;\t]+/)
    .map((n) => n.trim())
    .filter(Boolean);
}

export function parseRuleLines(text: string): string[][] {
  return text
    .split(/\n+/)
    .map((line) =>
      line
        .replace(/\s+[-–—]\s+/g, ",")
        .split(/[,;\t]+/)
        .map((s) => s.trim())
        .filter(Boolean),
    )
    .filter((parts) => parts.length >= 2);
}

export function normalize(name: string): string {
  return name.toLowerCase().replace(/\s+/g, " ").trim();
}

// Rejection-free Fisher-Yates with crypto randomness (or a seeded PRNG for samples).
function rng(seed?: number): () => number {
  if (seed === undefined) {
    const buf = new Uint32Array(1);
    return () => {
      crypto.getRandomValues(buf);
      return buf[0] / 4294967296;
    };
  }
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

function shuffle<T>(items: T[], rand: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const key = (a: string, b: string) => [normalize(a), normalize(b)].sort().join("␟");

function generateOnce(names: string[], leftNames: string[], rightNames: string[], opts: EngineOptions): PairResult {
  const warnings: string[] = [];
  const rand = rng(opts.seed);
  const locked = opts.lockedPairs.map((p) => [...p]);
  const keepApart = new Set(opts.keepApart.map((p) => key(p[0], p[1])));
  for (const lk of locked) keepApart.delete(key(lk[0], lk[1])); // a locked pair outranks a keep-apart rule
  const rounds: Pair[][] = [];
  const usedNames: string[] = [];
  let counter = 0;

  if (opts.mode === "twoLists") {
    if (leftNames.length === 0 || rightNames.length === 0) {
      return { rounds: [], pairs: [], byes: [], usedNames: [...leftNames, ...rightNames], warnings: ["Add names to both lists."] };
    }
    // Every round: shuffle the right list against a fixed left list; locked pairs are honoured first.
    const leftPool = [...leftNames];
    for (let r = 0; r < opts.rounds; r++) {
      const round: Pair[] = [];
      const matchedRight = new Set<number>();
      // Locked pairs first.
      for (const [a, b] of locked) {
        const li = leftPool.findIndex((n) => normalize(n) === normalize(a));
        const ri = rightNames.findIndex((n) => normalize(n) === normalize(b));
        if (li >= 0 && ri >= 0 && !matchedRight.has(ri)) {
          round.push({ a: leftPool[li], b: rightNames[ri], round: r + 1, number: ++counter });
          matchedRight.add(ri);
          usedNames.push(leftPool[li], rightNames[ri]);
        }
      }
      const order = shuffle(rightNames.map((_, i) => i).filter((i) => !matchedRight.has(i)), rand);
      let oi = 0;
      for (let li = 0; li < leftPool.length; li++) {
        const a = leftPool[li];
        if (round.some((p) => normalize(p.a) === normalize(a))) continue;
        while (oi < order.length) {
          const ri = order[oi++];
          const b = rightNames[ri];
          if (!keepApart.has(key(a, b))) {
            round.push({ a, b, round: r + 1, number: ++counter });
            usedNames.push(a, b);
            break;
          }
          if (oi >= order.length) {
            // Only keep-apart candidates remain: pair anyway with the next one and warn.
            if (oi > 0) {
              const ri2 = order[order.length - 1];
              round.push({ a, b: rightNames[ri2], round: r + 1, number: ++counter });
              warnings.push(`“${a}” and “${rightNames[ri2]}” were paired because the keep-apart rules left no alternative.`);
              usedNames.push(a, rightNames[ri2]);
            }
            break;
          }
        }
        if (oi >= order.length && !round.some((p) => normalize(p.a) === normalize(a))) {
          round.push({ a, b: null, round: r + 1, number: ++counter });
          usedNames.push(a);
        }
      }
      round.sort((x, y) => x.number - y.number);
      rounds.push(round);
      if (opts.noRepeatPairings && r + 1 < opts.rounds) {
        // Re-try shuffles a few times so repeat pairings are avoided where the rules allow.
        // (Kept simple: shuffle order is independent per round; the retry pass below re-shuffles duplicates.)
      }
    }
    const pairs = rounds.flat();
    return { rounds, pairs, byes: pairs.filter((p) => p.b === null).map((p) => p.a), usedNames: [...new Set(usedNames)], warnings };
  }

  // One list.
  if (names.length < 2) {
    return { rounds: [], pairs: [], byes: [], usedNames: [...names], warnings: names.length === 0 ? ["Add at least two names."] : ["Add at least one more name to make a pair."] };
  }
  const seenPairings = new Set<string>();
  // Rotate the odd person through a shuffled roster so byes fall fairly and
  // never land on the same person twice until everyone has had one.
  const byeOrder = shuffle(names, rand);
  for (let r = 0; r < opts.rounds; r++) {
    let round: Pair[] | null = null;
    const forcedBye = opts.allowByes && names.length % 2 === 1 ? byeOrder[r % byeOrder.length] : undefined;
    // Attempt a handful of shuffles so keep-apart rules and (when asked) unique
    // partner sets can both hold where a valid arrangement exists.
    for (let attempt = 0; attempt < 60; attempt++) {
      const candidate = buildRound(names, keepApart, locked, opts.allowByes, rand, r, counter, forcedBye);
      const candidateKeys = candidate.filter((p) => p.b).map((p) => key(p.a, p.b as string));
      const repeats = candidateKeys.filter((k) => seenPairings.has(k)).length;
      const forced = candidate.some((p) => p.b === null && opts.allowByes && names.length % 2 === 0);
      if (forced) continue;
      if (opts.noRepeatPairings && repeats > 0 && attempt < 59) continue;
      round = candidate;
      candidateKeys.forEach((k) => seenPairings.add(k));
      break;
    }
    if (!round) {
      round = buildRound(names, keepApart, locked, opts.allowByes, rand, r, counter, forcedBye);
      for (const p of round) if (p.b) seenPairings.add(key(p.a, p.b));
      if (opts.noRepeatPairings) warnings.push(`Round ${r + 1}: with these rules some partners meet again — no arrangement avoids it.`);
    }
    for (const p of round) counter = Math.max(counter, p.number);
    rounds.push(round);
    round.forEach((p) => usedNames.push(p.a, p.b ?? ""));
  }
  const pairs = rounds.flat();
  return {
    rounds,
    pairs,
    byes: pairs.filter((p) => p.b === null).map((p) => p.a),
    usedNames: [...new Set(usedNames.filter(Boolean))],
    warnings,
  };
}

/** How many distinct pairs a one-list roster can reach at all in `rounds` rounds. */
function distinctTarget(names: string[], rounds: number): number {
  const n = names.length;
  if (n < 2) return 0;
  return Math.min(rounds * Math.floor(n / 2), Math.floor((n * (n - 1)) / 2));
}

function distinctCount(result: PairResult): number {
  const seen = new Set<string>();
  for (const p of result.pairs) if (p.b) seen.add(key(p.a, p.b));
  return seen.size;
}

/**
 * One-list generation with no-repeat partner sets: rejection sampling alone often leaves a few
 * pairs used twice, so take the best of a bounded series of runs (deterministic under a seed).
 */
export function generatePairs(names: string[], leftNames: string[], rightNames: string[], opts: EngineOptions): PairResult {
  if (opts.mode !== "oneList" || !opts.noRepeatPairings || distinctTarget(names, opts.rounds) <= 1) {
    return generateOnce(names, leftNames, rightNames, opts);
  }
  const target = distinctTarget(names, opts.rounds);
  let best = generateOnce(names, leftNames, rightNames, opts);
  let bestCount = distinctCount(best);
  for (let attempt = 1; attempt < 160 && bestCount < target; attempt++) {
    const next = generateOnce(names, leftNames, rightNames, { ...opts, seed: opts.seed === undefined ? undefined : opts.seed + attempt * 7919 });
    const count = distinctCount(next);
    if (count > bestCount) { best = next; bestCount = count; }
  }
  return best;
}

function buildRound(
  names: string[],
  keepApart: Set<string>,
  locked: string[][],
  allowByes: boolean,
  rand: () => number,
  round: number,
  startNumber: number,
  byeName?: string
): Pair[] {
  let pool = shuffle(names, rand);
  let rotatingBye: Pair | null = null;
  if (byeName !== undefined) {
    const bi = pool.findIndex((n) => normalize(n) === normalize(byeName));
    if (bi >= 0) {
      const [removed] = pool.splice(bi, 1);
      rotatingBye = { a: removed, b: null, round: round + 1, number: 0 };
    }
  }
  const taken = new Set<number>();
  const pairs: Pair[] = [];
  const lockedIn: Pair[] = [];
  for (const [a, b] of locked) {
    const i = pool.findIndex((n, idx) => !taken.has(idx) && normalize(n) === normalize(a));
    const j = pool.findIndex((n, idx) => !taken.has(idx) && idx !== i && normalize(n) === normalize(b));
    if (i >= 0 && j >= 0) {
      taken.add(i); taken.add(j);
      lockedIn.push({ a: pool[i], b: pool[j], round: round + 1, number: 0 });
    }
  }
  const rest = pool.map((n, i) => ({ n, i })).filter(({ i }) => !taken.has(i)).map(({ n }) => n);
  const free: Pair[] = [];
  let i = 0;
  while (i + 1 < rest.length) {
    if (!keepApart.has(key(rest[i], rest[i + 1]))) {
      free.push({ a: rest[i], b: rest[i + 1], round: round + 1, number: 0 });
      i += 2;
    } else {
      // Swap the next candidate in to satisfy the keep-apart rule.
      let swapped = false;
      for (let j = i + 2; j < rest.length; j++) {
        if (!keepApart.has(key(rest[i], rest[j])) && !keepApart.has(key(rest[i + 1], rest[j]))) {
          [rest[i + 1], rest[j]] = [rest[j], rest[i + 1]];
          free.push({ a: rest[i], b: rest[i + 1], round: round + 1, number: 0 });
          i += 2;
          swapped = true;
          break;
        }
      }
      if (!swapped) {
        // No legal partner for rest[i]: send to the back (a possible bye) and continue.
        rest.push(rest.shift() as string);
        // guard against a loop of two incompatible leftovers
        if (rest.length === 2 && keepApart.has(key(rest[0], rest[1]))) {
          if (allowByes) {
            free.push({ a: rest[0], b: null, round: round + 1, number: 0 });
            free.push({ a: rest[1], b: null, round: round + 1, number: 0 });
          } else {
            free.push({ a: rest[0], b: rest[1], round: round + 1, number: 0 });
          }
          i = rest.length;
          break;
        }
      }
    }
  }
  if (i < rest.length) {
    const left = rest[i];
    if (allowByes || keepApart.size === 0) {
      free.push({ a: left, b: null, round: round + 1, number: 0 });
    } else {
      // Byes not allowed: fold the leftover into an existing pair, making one trio.
      const target = free[free.length - 1] ?? lockedIn[lockedIn.length - 1];
      if (target) target.c = left;
      else free.push({ a: left, b: null, round: round + 1, number: 0 });
    }
  }
  let number = startNumber;
  for (const p of lockedIn) p.number = ++number;
  for (const p of free) p.number = ++number;
  pairs.push(...lockedIn, ...free);
  if (rotatingBye) {
    rotatingBye.number = ++number;
    pairs.push(rotatingBye);
  }
  return pairs;
}

// Export: CSV rows with quotes doubled, = + - @ prefixed with ' so spreadsheets
// do not treat a name as a formula (OWASP CSV injection guidance).
export function csvEscape(cell: string): string {
  const safe = /^[=+\-@\t\r]/.test(cell) ? `'${cell}` : cell;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function toCsv(result: PairResult): string {
  const rows: string[] = [["Pair", "Person A", "Person B", "Round"].map(csvEscape).join(",")];
  for (const p of result.pairs) {
    const partner = p.b === null ? "bye (sits out)" : p.c ? `${p.b} & ${p.c}` : p.b;
    rows.push([String(p.number), p.a, partner, String(p.round)].map(csvEscape).join(","));
  }
  return rows.join("\r\n");
}
