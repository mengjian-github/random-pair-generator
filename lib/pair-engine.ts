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

type Member = { id: number; name: string; side: number };
type Group = Member[];
const contact = (a: Member, b: Member) => Math.min(a.id,b.id) + ":" + Math.max(a.id,b.id);

/** Schedule by input row so that two people with the same name both get a place. */
export function generatePairs(names: string[], leftNames: string[], rightNames: string[], opts: EngineOptions): PairResult {
  const two = opts.mode === "twoLists";
  const random = rng(opts.seed);
  const left = two ? leftNames : names;
  const people = [...left, ...(two ? rightNames : [])].map((name, id) => ({ name, id, side: Number(id >= left.length) }));
  const fail = (reason: string): PairResult => ({ rounds: [], pairs: [], byes: [], usedNames: [], warnings: [reason] });
  if (two && (!left.length || !rightNames.length)) return fail("Add names to both lists.");
  if (people.length < 2) return fail("Add at least two names.");
  const forbidden = new Set(opts.keepApart.map(([a,b]) => key(a,b)));
  const apart = (a: Member, b: Member) => forbidden.size > 0 && forbidden.has(key(a.name,b.name));
  const locked: Group[] = [];
  const taken = new Set<number>();
  for (const [a,b] of opts.lockedPairs) {
    const one = people.filter(p => normalize(p.name) === normalize(a));
    const other = people.filter(p => normalize(p.name) === normalize(b));
    if (one.length !== 1 || other.length !== 1) return fail("Each locked name must identify one person. Check the spelling or add initials.");
    const x = one[0], y = other[0];
    if (x === y || taken.has(x.id) || taken.has(y.id) || (two && x.side === y.side)) {
      return fail("Check locked pairs. Use each person once and match across lists in two-list mode.");
    }
    if (apart(x,y)) return fail("Remove the conflicting rule. A locked pair cannot also be kept apart.");
    taken.add(x.id); taken.add(y.id);
    locked.push(x.side === 1 ? [y,x] : [x,y]);
  }
  const free = people.filter(p => !taken.has(p.id));
  const sideA = free.filter(p => !p.side), sideB = free.filter(p => p.side);
  const split = sideA.length <= sideB.length;
  const trio = !two && !opts.allowByes && free.length % 2 === 1;
  const rounds: Pair[][] = [];
  const seen = new Set<string>();
  const byes = new Map<number, number>();
  const used = (a: Member, b: Member) => opts.noRepeatPairings && seen.has(contact(a,b));
  const needsRules = forbidden.size > 0;
  const wheel: (Member | null)[] = shuffle(free, random);
  if (wheel.length % 2) wheel.push(null);
  const smaller = shuffle(split ? sideA : sideB, random);
  const larger = shuffle(split ? sideB : sideA, random);

  // Without exclusions, use a complete rotation. The null slot is the bye.
  function rotate(r: number): Group[] {
    const groups: Group[] = [];
    if (two) {
      for (let i=0; i<larger.length; i++) {
        const a=smaller[i], b=larger[(i+r)%larger.length];
        groups.push(!a ? [b] : split ? [a,b] : [b,a]);
      }
    } else {
      for (let i=0; i<wheel.length/2; i++) {
        const a=wheel[i], b=wheel[wheel.length-1-i];
        if (a && b) groups.push([a,b]);
        else if (a || b) groups.push([(a || b)!]);
      }
      if (wheel.length > 2) wheel.splice(1, 0, wheel.pop()!);
    }
    return groups;
  }

  function joinTrio(groups: Group[], fresh: boolean): boolean {
    if (!trio) return true;
    const at = groups.findIndex(g => g.length === 1);
    if (at < 0) return false;
    const extra = groups[at][0];
    // Preserve a locked pair on its own whenever an unlocked pair can take the third person.
    const suitable = (g: Group) => g.length === 2 && g.every(p => !apart(p,extra) && (!fresh || !used(p,extra)));
    const target = groups.slice(locked.length).find(suitable) ?? groups.find(suitable);
    if (!target) return false;
    target.push(extra);
    groups.splice(at,1);
    return true;
  }

  // Every search step removes a pair or a permitted bye. An impossible
  // constraint must leave the names editable, never silently break a rule.
  function constrained(fresh: boolean): Group[] | null {
    let steps = 20000;
    const groups = locked.map(group => group.slice());
    const rest = shuffle(free, random);
    const slots = two ? Math.abs(sideA.length-sideB.length) : rest.length%2;
    const byeSide = Number(split);
    const canSit = (p: Member) => !two || p.side === byeSide;
    const benefit = (p: Member) => byes.get(p.id) ?? 0;
    const order = rest.filter(canSit).sort((a,b) => benefit(a)-benefit(b));
    const priority = new Set(order.slice(0,slots).map(p => p.id));
    rest.sort((a,b) => Number(priority.has(b.id)) - Number(priority.has(a.id)));
    function search(pool: Member[], leftOver: number): boolean {
      if (--steps < 0) return false;
      if (!pool.length) return leftOver === 0 && joinTrio(groups, fresh);
      const [first,...tail] = pool;
      function sit(): boolean {
        groups.push([first]);
        if (search(tail,leftOver-1)) return true;
        groups.pop();
        return false;
      }
      if (leftOver && priority.has(first.id) && sit()) return true;
      for (let i=0; i<tail.length && steps>0; i++) {
        const next = tail[i];
        if ((two && first.side===next.side) || apart(first,next) || (fresh && used(first,next))) continue;
        groups.push(first.side ? [next,first] : [first,next]);
        if (search([...tail.slice(0,i),...tail.slice(i+1)],leftOver)) return true;
        groups.pop();
      }
      return leftOver>0 && canSit(first) && !priority.has(first.id) && sit();
    }
    if (rest.length > 250) {
      // Keep large rosters iterative. Try only whole schedules which meet
      // the hard rules; never pair a forbidden leftover.
      for (let pass=0; pass<32; pass++) {
        const candidate=locked.map(group=>group.slice());
        const pool=shuffle(rest,random);
        const spare=pool.filter(canSit).sort((a,b)=>benefit(a)-benefit(b)).slice(0,slots);
        for (const member of spare) candidate.push([member]);
        const exclude=new Set(spare);
        const list=pool.filter(x=>!exclude.has(x));
        let valid=true;
        while (list.length) {
          const x=list.pop()!;
          const i=list.findIndex(y=>(!two || x.side!==y.side) && !apart(x,y) && (!fresh || !used(x,y)));
          if (i<0) {valid=false;break;}
          const y=list.splice(i,1)[0];
          candidate.push(x.side ? [y,x] : [x,y]);
        }
        if (valid && joinTrio(candidate,fresh)) return candidate;
      }
      return null;
    }
    return search(rest,slots) ? groups : null;
  }

  let count=0;
  for (let r=0; r<opts.rounds; r++) {
    let groups: Group[] | null;
    if (!needsRules) {
      groups = [...locked.map(group=>group.slice()), ...rotate(r)];
      if (!joinTrio(groups,true) && (opts.noRepeatPairings || !joinTrio(groups,false))) groups=null;
      if (groups && opts.noRepeatPairings) {
        // The rotation wheel repeats after its last fresh round; refuse the
        // repeat honestly instead of quietly re-pairing people.
        const freshRound = groups.slice(locked.length).every(group => {
          for (let i=0;i<group.length;i++) for (let j=i+1;j<group.length;j++) if (seen.has(contact(group[i],group[j]))) return false;
          return true;
        });
        if (!freshRound) groups=null;
      }
    } else {
      groups = opts.noRepeatPairings ? constrained(true) : constrained(true) ?? constrained(false);
    }
    if (!groups) {
      if (opts.noRepeatPairings && r > 0) return fail(`With ${free.length} free names and no repeat partners, at most ${r} ${r===1?"round fits":"rounds fit"}. Set rounds to ${r}, or turn off no repeats.`);
      return fail("Could not match everyone under these rules. Check the keep-apart and locked pairs or change the odd-person rule.");
    }
    const round: Pair[] = [];
    for (const group of groups) {
      for (let i=0;i<group.length;i++) for (let j=i+1;j<group.length;j++) seen.add(contact(group[i],group[j]));
      const [a,b,c]=group;
      if (!b) byes.set(a.id, (byes.get(a.id) ?? 0)+1);
      round.push({a:a.name,b:b?.name ?? null,...(c ? {c:c.name} : {}),round:r+1,number:++count});
    }
    rounds.push(round);
  }
  const pairs=rounds.flat();
  return {rounds,pairs,byes:pairs.filter(p=>p.b===null).map(p=>p.a),usedNames:people.map(p=>p.name),warnings:[]};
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
