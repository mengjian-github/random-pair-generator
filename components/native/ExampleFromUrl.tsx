"use client";

import { useEffect } from "react";
import { ALGORITHM_EXAMPLE, ALGORITHM_EXAMPLE_ID } from "../../lib/algorithm-example";

/**
 * Mounted on the home page after the tool. When the URL carries the
 * whitelisted ?example=algorithm-8 (the link from
 * /random-pairing-algorithm/), it loads the published fixed-seed example
 * into the tool through the same event the
 * on-page example loaders use. The tool's own effect registers its listener
 * before this sibling's effect runs, so the dispatch is never lost.
 */
export function ExampleFromUrl() {
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("example");
    if (id !== ALGORITHM_EXAMPLE_ID) return;
    window.dispatchEvent(
      new CustomEvent("pg-load-example", { detail: { ...ALGORITHM_EXAMPLE } })
    );
  }, []);
  return null;
}
