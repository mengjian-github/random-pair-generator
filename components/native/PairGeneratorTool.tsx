"use client";

import { useEffect, useRef, useState } from "react";
import { generatePairs, parseNames, parseRuleLines, toCsv, type PairResult } from "@/lib/pair-engine";
import { formatMessage, uiStringsFor } from "@/lib/ui-strings";
import { track } from "@/lib/shipsite-events";

export type ToolLoadRequest = {
  roster: string;
  exclusions?: string;
  lockedPairs?: string;
  rounds?: number;
  seed?: number;
  nonce: number;
};

const FIRST_SAMPLE = "Ada\nBen\nCara\nDan\nEve\nFinn\nGia\nHugo";
const SECOND_SAMPLE = "June\nOmar\nTess\nBea\nSol\nMicah";

type State = "idle" | "working" | "success" | "error";

function computePresetResult(roster: string, rounds: number): PairResult | null {
  try {
    const next = generatePairs(parseNames(roster), [], [], {
      mode: "oneList",
      rounds,
      keepApart: [],
      lockedPairs: [],
      allowByes: true,
      noRepeatPairings: true,
      seed: 20261228,
    });
    return next.pairs.length ? next : null;
  } catch {
    return null;
  }
}

export function PairGeneratorTool({
  language = "en",
  toolId = "pair-engine",
  initialRoster,
  initialRounds,
  loadRequest,
}: {
  language?: string;
  toolId?: string;
  initialRoster?: string;
  initialRounds?: number;
  loadRequest?: ToolLoadRequest;
}) {
  const t = uiStringsFor(language);
  const [presetResult] = useState(() => computePresetResult(initialRoster ?? FIRST_SAMPLE, initialRounds ?? 5));
  const [roster, setRoster] = useState(initialRoster ?? FIRST_SAMPLE);
  const [listB, setListB] = useState("");
  const [mode, setMode] = useState<"oneList" | "twoLists">("oneList");
  const modeTouched = useRef(false);
  const [rounds, setRounds] = useState(String(initialRounds ?? 5));
  const [oddHandling, setOddHandling] = useState<"bye" | "trio">("bye");
  const [exclusions, setExclusions] = useState("");
  const [lockedPairs, setLockedPairs] = useState("");
  const [noRepeat, setNoRepeat] = useState<"true" | "false">("true");
  const [seedText, setSeedText] = useState("");
  const [result, setResult] = useState<PairResult | null>(presetResult);
  const [state, setState] = useState<State>(presetResult ? "success" : "idle");
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [sampleNote, setSampleNote] = useState(false);
  const [sampleIndex, setSampleIndex] = useState(0);
  const resultRevision = useRef(0);
  const resultRef = useRef<HTMLDivElement | null>(null);
  const reveal = useRef<"example" | "generate" | null>(null);
  useEffect(() => {
    const output = resultRef.current;
    const why = reveal.current;
    if (!why || !result || !output) return;
    reveal.current = null;
    if (why === "example") output.focus({ preventScroll: true });
    const header = document.querySelector(".site-header")?.getBoundingClientRect().bottom ?? 0;
    const top = Math.max(0, header) + 16;
    const rect = output.getBoundingClientRect();
    if (rect.top < top || rect.bottom > window.innerHeight) {
      window.scrollBy({
        top: rect.top - top,
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      });
    }
  }, [result]);
  // True only once a visitor's own Generate click has produced a result.
  // The deterministic preset shown on load is never counted as tool usage.
  const userGenerated = useRef(false);

  useEffect(() => {
    return () => {
      resultRevision.current += 1;
    };
  }, []);

  useEffect(() => {
    if (!initialRoster) return;
    const preset = computePresetResult(initialRoster, initialRounds ?? 5);
    if (preset) {
      setResult(preset);
      setState("success");
    }
  }, [initialRoster, initialRounds]);

  useEffect(() => {
    function onLoadExample(event: Event) {
      const detail = (event as CustomEvent<{ roster?: string; exclusions?: string; lockedPairs?: string; rounds?: number; seed?: number }>).detail;
      if (!detail || !detail.roster) return;
      setMode("oneList");
      modeTouched.current = true;
      setOddHandling("bye");
      setSampleNote(false);
      void runGenerate(detail);
      setRoster(detail.roster);
      setListB("");
      setExclusions(detail.exclusions ?? "");
      setLockedPairs(detail.lockedPairs ?? "");
      setNoRepeat("true");
      setSeedText(detail.seed !== undefined ? String(detail.seed) : "");
      if (detail.rounds !== undefined) setRounds(String(detail.rounds));
    }
    window.addEventListener("pg-load-example", onLoadExample);
    return () => window.removeEventListener("pg-load-example", onLoadExample);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const namesA = parseNames(roster);
  const namesB = parseNames(listB);
  // Two-list pairing needs names on both sides. With list B empty the tool
  // pairs within list A (and says so beside the field) instead of leaving the
  // visitor behind a disabled button they cannot clear.
  const wantsTwo = modeTouched.current
    ? mode === "twoLists"
    : mode === "twoLists" || namesB.length > 0;
  const isTwo = wantsTwo && namesB.length > 0;
  const effectiveMode: "oneList" | "twoLists" = isTwo ? "twoLists" : "oneList";
  const roundsNum = Number(rounds);
  const roundsValid = Number.isInteger(roundsNum) && roundsNum >= 1 && roundsNum <= 20;
  const hasEnough = isTwo ? namesA.length >= 1 && namesB.length >= 1 : namesA.length >= 2;
  const ready = hasEnough && roundsValid && state !== "working";

  function invalidatePairs() {
    resultRevision.current += 1;
    reveal.current = null;
    setResult(null);
    setState("idle");
    setError(null);
    setCopied(false);
    setSampleNote(false);
  }

  function setNativeListBValue(value: string) {
    setListB(value);
  }

  async function runGenerate(load?: { seed?: number; roster?: string; exclusions?: string; lockedPairs?: string; rounds?: number }) {
    if (!load && !ready) return;
    // Editing a list or constraint also cancels the run that used the previous inputs.
    const revision = ++resultRevision.current;
    const rosterVal = load?.roster ?? roster;
    const exclusionsVal = load?.exclusions ?? exclusions;
    const lockedVal = load?.lockedPairs ?? lockedPairs;
    const roundsVal = load?.rounds !== undefined ? load.rounds : Number(rounds);
    const listA = parseNames(rosterVal);
    setError(null);
    setCopied(false);
    setResult(null);
    setState("working");
    // The visitor actively started this run: count it as tool usage even when
    // the kit watcher skipped the sample flow or the 90ms working state.
    track("task_start", { capability: toolId });
    await new Promise((resolve) => setTimeout(resolve, 90));
    if (resultRevision.current !== revision) return;
    const twoRun = load?.roster !== undefined ? false : effectiveMode === "twoLists";
    const loadBNames = parseNames(load?.roster !== undefined ? "" : listB);
    const loadKa = parseRuleLines(exclusionsVal);
    const loadLp = parseRuleLines(lockedVal);
    try {
      const ka = loadKa;
      const lp = loadLp;
      const keepMap = new Map<string, [string, string]>();
      for (const [a, b] of ka) keepMap.set([a, b].map((s) => s.toLowerCase()).sort().join("|"), [a, b]);
      for (const [a, b] of lp) {
        const k = [a, b].map((s) => s.toLowerCase()).sort().join("|");
        if (keepMap.has(k)) {
          const orig = keepMap.get(k)!;
          setError(formatMessage(t.errorConflict, { a: orig[0], b: orig[1] }));
          setState("error");
          setResult(null);
          return;
        }
      }
      const noRepeatOn = load?.roster !== undefined ? true : noRepeat === "true";
      if (noRepeatOn) {
        const freeCount = twoRun
          ? Math.max(listA.length - lp.length, loadBNames.length - lp.length)
          : listA.length - 2 * lp.length;
        const maxRounds = freeCount % 2 === 0 ? freeCount - 1 : freeCount;
        if (freeCount >= 2 && roundsVal > maxRounds) {
          setError(`With ${freeCount} free names and no repeat partners, at most ${maxRounds} rounds fit. Set rounds to ${maxRounds}, or turn off no repeats.`);
          setState("error");
          setResult(null);
          return;
        }
      }
      const seedVal = load?.seed !== undefined ? load.seed : (seedText.trim() === "" ? undefined : Number(seedText));
      const next = generatePairs(listA, twoRun ? listA : [], twoRun ? loadBNames : [], {
        mode: twoRun ? "twoLists" : "oneList",
        rounds: roundsVal,
        keepApart: ka,
        lockedPairs: lp,
        allowByes: load?.roster !== undefined || oddHandling === "bye",
        noRepeatPairings: noRepeatOn,
        seed: seedVal,
      });
      if (!next.pairs.length && next.warnings.length) {
        setError(next.warnings.join(" "));
        setState("error");
        setResult(null);
        return;
      }
      reveal.current = load?.roster !== undefined ? "example" : "generate";
      setResult(next);
      setState("success");
      // This result came from a run the visitor started: mark it and record the
      // "used the tool" completion here, in case the kit watcher skipped the flow.
      userGenerated.current = true;
      track("task_complete", { capability: toolId, method: "generate" });
    } catch {
      setError(t.errorGeneric);
      setState("error");
    }
  }

  function handleStartPress() {
    if (!hasEnough || !roundsValid) {
      setError(!roundsValid ? t.errorBadRounds : namesA.length === 0 && namesB.length === 0 ? t.errorNoNames : t.errorTooFew);
      setState("error");
      return;
    }
    void runGenerate();
  }

  function trySample() {
    invalidatePairs();
    const text = sampleIndex % 2 === 0 ? FIRST_SAMPLE : SECOND_SAMPLE;
    setRoster(text);
    setListB("");
    setExclusions("");
    setLockedPairs("");
    setNoRepeat("true");
    setSeedText("");
    setMode("oneList");
    modeTouched.current = true;
    setSampleIndex((i) => i + 1);
    setSampleNote(text === FIRST_SAMPLE);
  }

  function swapLists() {
    invalidatePairs();
    const a = roster;
    setRoster(listB);
    setNativeListBValue(a);
    modeTouched.current = true;
    setMode("twoLists");
  }

  function resetAll() {
    invalidatePairs();
    setRoster("");
    setListB("");
    setExclusions("");
    setLockedPairs("");
    setNoRepeat("true");
    setSeedText("");
    setRounds("1");
  }

  function plainText(): string {
    if (!result) return "";
    const lines: string[] = [];
    result.rounds.forEach((round, i) => {
      lines.push(formatMessage(t.roundHeading, { n: i + 1 }));
      round.forEach((p) => {
        lines.push(p.b ? `${p.number}. ${p.a} & ${p.b}${p.c ? ` & ${p.c}` : ""}` : `${p.number}. ${p.a} — ${t.byeWord} (${t.byeNote})`);
      });
    });
    return lines.join("\n");
  }

  async function copyResult() {
    const revision = resultRevision.current;
    try {
      await navigator.clipboard.writeText(plainText());
      if (revision !== resultRevision.current) return;
      setCopied(true);
      if (userGenerated.current) track("export", { capability: toolId, method: "copy" });
      setTimeout(() => {
        if (revision === resultRevision.current) setCopied(false);
      }, 1800);
    } catch {
      if (revision === resultRevision.current) setCopied(false);
    }
  }

  function downloadCsv() {
    if (!result) return;
    if (userGenerated.current) track("export", { capability: toolId, method: "csv" });
    const blob = new Blob(["\uFEFF" + toCsv(result)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "pairs.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const uniquePairs = result ? new Set(result.pairs.filter((p) => p.b).map((p) => [p.a, p.b as string].map((s) => s.toLowerCase()).sort().join("|"))).size : 0;
  const byesInResult = result ? result.byes.length : 0;
  const allByesDifferent = result
    ? new Set(result.byes.map((n) => n.toLowerCase())).size === result.byes.length
    : false;
  const remainderNames = result
    ? Array.from(new Set(result.pairs.filter((p) => p.b === null).map((p) => p.a)))
    : [];

  return (
    <div
      className="pg-tool"
      data-capability={toolId}
      data-operation="pair"
      data-state={state === "success" ? "result" : state}
      aria-busy={state === "working"}
      role="region"
      aria-label={t.toolLabel}
    >
      <div className="pg-toolbar">
        <div className="pg-toolbar-side">
          <span className="pg-count" aria-live="polite">
            {isTwo ? formatMessage(t.statusTwoLists, { a: namesA.length, b: namesB.length }) : formatMessage(t.namesCount, { count: namesA.length })}
          </span>
          <button
            type="button"
            className="pg-sample-btn"
            data-tool-action="try-sample"
            data-shipsite-example
            onClick={trySample}
          >
            {t.sample}
          </button>
          <span className="pg-hint pg-sample-credit" data-shipsite-example-credit>
            {t.sampleCredit}
          </span>
        </div>
      </div>

      <div className={`pg-inputs ${isTwo ? "is-two" : ""}`}>
        <label className="pg-field">
          <span className="pg-label">{isTwo ? t.listALabel : t.rosterLabel}</span>
          <textarea
            data-tool-input="roster"
            rows={isTwo ? 6 : 6}
            value={roster}
            placeholder={t.rosterPlaceholder}
            onChange={(e) => { invalidatePairs(); setRoster(e.target.value); }}
          />
        </label>
      </div>
      {sampleNote ? <p className="pg-sample-note" data-shipsite-sample>{t.sampleNote}</p> : null}

      <div className="pg-settings">
        <label className="pg-field pg-rounds">
          <span className="pg-label">{t.roundsLabel}</span>
          <input
            type="number"
            data-tool-input="rounds"
            min={1}
            max={20}
            value={rounds}
            onChange={(e) => { invalidatePairs(); setRounds(e.target.value); }}
          />
        </label>
        <details className="pg-rules">
          <summary>{t.optionsLabel}</summary>
          <div className="pg-rules-grid">
            <label className="pg-field pg-odd">
          <span className="pg-label">{t.oddLabel}</span>
          <select
            data-tool-input="odd-rule"
            value={oddHandling}
            onChange={(e) => { invalidatePairs(); setOddHandling(e.target.value as "bye" | "trio"); }}
          >
            <option value="bye">{t.oddBye}</option>
            <option value="trio">{t.oddTrio}</option>
          </select>
        </label>
            <label className="pg-field">
              <span className="pg-label">{t.modeLabel}</span>
              <select
                data-tool-input="mode"
                value={mode}
                onChange={(e) => {
                  invalidatePairs();
                  setMode(e.target.value as "oneList" | "twoLists");
                  modeTouched.current = true;
                }}
              >
                <option value="oneList">{t.modeOneList}</option>
                <option value="twoLists">{t.modeTwoLists}</option>
              </select>
            </label>
            <label className="pg-field">
              <span className="pg-label">{t.listBLabel}</span>
              <textarea
                data-tool-input="list-b"
                rows={4}
                value={listB}
                placeholder={t.listBPlaceholder}
                onChange={(e) => {
                  invalidatePairs();
                  setListB(e.target.value);
                  if (e.target.value.trim() && !modeTouched.current) setMode("twoLists");
                }}
              />
              {mode === "twoLists" && namesB.length === 0 && (
                <span className="pg-hint">{t.listBEmptyHint}</span>
              )}
            </label>
            <label className="pg-field">
              <span className="pg-label">{t.exclusionsLabel}</span>
              <textarea
                data-tool-input="keep-apart"
                rows={2}
                value={exclusions}
                placeholder={t.exclusionsPlaceholder}
                onChange={(e) => { invalidatePairs(); setExclusions(e.target.value); }}
              />
            </label>
            <label className="pg-field">
              <span className="pg-label">{t.lockedLabel}</span>
              <textarea
                data-tool-input="locked-pairs"
                rows={2}
                value={lockedPairs}
                placeholder={t.lockedPlaceholder}
                onChange={(e) => { invalidatePairs(); setLockedPairs(e.target.value); }}
              />
            </label>
            <div className="pg-field">
            <label htmlFor="pg-no-repeat">{t.noRepeatLabel}</label>
            <select
              id="pg-no-repeat"
              data-tool-input="no-repeat"
              value={noRepeat}
              onChange={(e) => { invalidatePairs(); setNoRepeat(e.target.value as "true" | "false"); }}
            >
              <option value="true">{t.noRepeatOn}</option>
              <option value="false">{t.noRepeatOff}</option>
            </select>
          </div>
          <div className="pg-field">
            <label htmlFor="pg-seed">{t.seedLabel}</label>
            <input
              id="pg-seed"
              type="number"
              inputMode="numeric"
              data-tool-input="seed"
              value={seedText}
              onChange={(e) => { invalidatePairs(); setSeedText(e.target.value); }}
            />
            <p className="pg-hint">{t.seedHint}</p>
          </div>
        </div>
      </details>
      </div>

      <div className="pg-primary-row">
        <button
          type="button"
          className={`pg-primary ${ready ? "is-ready" : "is-not-ready"}`}
          data-tool-start
          data-jtbd-action="generate"
          aria-disabled={!ready}
          onClick={handleStartPress}
        >
          {!ready && state !== "working" ? t.notReadyHint : state === "working" ? t.working : result ? t.generateAgain : t.generate}
        </button>
        {isTwo ? (
          <button type="button" className="pg-quiet-link" data-tool-action="swap" onClick={swapLists}>
            {t.swapLists}
          </button>
        ) : null}
      </div>

      {state === "working" ? (
        <div data-tool-output className="pg-working" role="status" aria-live="polite">
          <span>{t.statusWorking}</span>
          <span className="pg-progress-track" role="progressbar" aria-label={t.working} aria-valuemin={0} aria-valuemax={100} aria-valuenow={60}>
            <span className="pg-progress-fill" />
          </span>
        </div>
      ) : null}

      {state === "error" && error ? (
        <div data-tool-output className="pg-error-wrap" role="status">
          <p className="pg-error" data-tool-error role="alert">{error}</p>
          <button type="button" className="pg-quiet-link" data-tool-action="clear-error" onClick={() => { setError(null); setState("idle"); }}>
            {t.editInputs}
          </button>
        </div>
      ) : null}

      {state === "success" && result ? (
        <div data-tool-output ref={resultRef} tabIndex={-1} className="pg-result" aria-live="polite">
          <div className="pg-result-head">
            <div className="pg-result-summaries">
              <p className="pg-result-title">{t.resultTitle}</p>
              <p className="pg-result-summary">
                {formatMessage(t.pairsSummary, { pairs: uniquePairs, rounds: result.rounds.length })}
                {byesInResult > 0 && allByesDifferent ? ` · ${formatMessage(t.byesSummary, { byes: byesInResult })}` : ""}
              </p>
            </div>
            <div className="pg-result-actions">
              <button type="button" onClick={copyResult} data-tool-action="copy">{copied ? t.copied : t.copy}</button>
              <button type="button" onClick={downloadCsv} data-tool-action="download-csv">{t.downloadCsv}</button>
              <button type="button" onClick={() => window.print()} data-tool-action="print">{t.print}</button>
              <button type="button" onClick={resetAll} data-tool-action="reset">{t.reset}</button>
            </div>
          </div>

          {result.warnings.length ? (
            <ul className="pg-warnings">
              {result.warnings.map((w, i) => <li key={i}>{w}</li>)}
            </ul>
          ) : null}

          <div className="pg-rounds-list" data-result>
            {result.rounds.map((round, r) => (
              <section className="pg-round" key={r}>
                <h3>{formatMessage(t.roundHeading, { n: r + 1 })}</h3>
                <ol className="pg-pair-list" start={round[0]?.number ?? 1}>
                  {round.map((p) => (
                    <li key={p.number} data-pair-row className={p.b === null ? "is-bye" : ""}>
                      {p.b === null ? (
                        <span className="pair-line">
                          <span className="pair-name">{p.a}</span>
                          <span className="bye-pill">{t.byeWord}</span>
                          <span className="bye-note">{t.byeNote}</span>
                        </span>
                      ) : (
                        <span className="pair-line">
                          <span className="pair-name">{p.a}</span>
                          <span className="pair-amp">&amp;</span>
                          <span className="pair-name">{p.b}{p.c ? ` & ${p.c}` : ""}</span>
                        </span>
                      )}
                    </li>
                  ))}
                </ol>
              </section>
            ))}
          </div>

          {userGenerated.current ? (
            <p className="pg-feedback">
              {t.feedbackPrompt}{" "}
              <a href="/contact/?topic=feedback">{t.feedbackLink}</a>
            </p>
          ) : null}

          {remainderNames.length > 0 ? (
            <div className="pg-remainder">
              <p className="pg-remainder-label">{t.remainderLabel}</p>
              <p className="pg-remainder-names">
                {remainderNames.join(", ")} — {formatMessage(t.remainderSummary, { count: remainderNames.length })}
              </p>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
