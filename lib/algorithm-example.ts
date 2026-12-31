// The fixed-seed worked example shared by /random-pairing-algorithm/ and the
// home tool's one-click loader (?example=algorithm-8). Outputs were computed
// with this site's own lib/pair-engine.ts and are published in
// content/random-pairing-algorithm.json.
export const ALGORITHM_EXAMPLE_ID = "algorithm-8";

export const ALGORITHM_EXAMPLE = {
  roster: "Ada\nBen\nCara\nDan\nEve\nFinn\nGia\nHugo",
  rounds: 3,
  seed: 20261228,
  exclusions: "",
  lockedPairs: "",
};

// The same roster and seed with one lock and one keep-apart rule; the
// ruled variant published in the "rules" section of /random-pairing-algorithm/.
export const ALGORITHM_EXAMPLE_RULED = {
  ...ALGORITHM_EXAMPLE,
  exclusions: "Cara, Dan",
  lockedPairs: "Ada, Ben",
};
