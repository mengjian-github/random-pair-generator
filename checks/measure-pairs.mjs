// Independent property check of the pair generator's real CSV output.
// verify_live runs this after the browsers with SHIPSITE_URL set to the deployed site.
// It drives the tool with fixed seeds, downloads the CSV, parses it, and verifies the
// constraints the product promises: each person once per round, no repeat partners,
// keep-apart pairs never together, locked pairs together every round, byes all different.
import { chromium } from "playwright";
import fs from "node:fs/promises";

const base = (process.env.SHIPSITE_URL || "").replace(/\/$/, "");
if (!base) { console.error("SHIPSITE_URL is not set"); process.exit(2); }

const measures = [];
function measure(name, ok, value, unit, detail) {
  measures.push({ name, ok, value, unit, detail });
  console.log(`MEASURE ${JSON.stringify({ name, ok, value, unit, detail })}`);
}

// Minimal CSV parser for quoted cells with "" escapes.
function parseCsv(text) {
  const rows = [];
  let row = [], cell = "", inQ = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQ) {
      if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else inQ = false; }
      else cell += ch;
    } else if (ch === '"') inQ = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((c) => c !== "")) rows.push(row);
      row = [];
    } else cell += ch;
  }
  if (cell !== "" || row.length) { row.push(cell); if (row.some((c) => c !== "")) rows.push(row); }
  return rows;
}

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const page = await ctx.newPage();

async function runCase(c) {
  await page.goto(base + "/", { waitUntil: "networkidle" });
  await page.locator('[data-tool-input="roster"]').fill(c.roster);
  await page.locator("details.pg-rules summary").click();
  await page.locator('[data-tool-input="rounds"]').fill(String(c.rounds));
  await page.locator('[data-tool-input="seed"]').fill(String(c.seed));
  await page.locator('[data-tool-input="no-repeat"]').selectOption(c.noRepeat === false ? "false" : "true");
  await page.locator('[data-tool-input="odd-rule"]').selectOption(c.odd || "bye");
  await page.locator('[data-tool-input="keep-apart"]').fill(c.exclusions || "");
  await page.locator('[data-tool-input="locked-pairs"]').fill(c.locked || "");
  await page.locator("[data-tool-start]").click();
  await page.waitForFunction(() => document.querySelector('[data-capability="pair-generator"]')?.getAttribute("data-state") === "result", null, { timeout: 30000 });
  const [dl] = await Promise.all([
    page.waitForEvent("download", { timeout: 20000 }),
    page.locator('[data-tool-action="download-csv"]').click(),
  ]);
  const p = await dl.path();
  const text = await fs.readFile(p, "utf8");
  const rows = parseCsv(text).slice(1); // drop header
  return rows.map(([num, a, b, round]) => ({ num, a, b, round: Number(round) }));
}

function partners(rows) {
  // unordered partner keys for real pairs (not byes/trios)
  const keys = [];
  for (const r of rows) {
    if (r.b === "bye (sits out)" || r.b.includes(" & ")) continue;
    keys.push([r.a.toLowerCase(), r.b.toLowerCase()].sort().join("|"));
  }
  return keys;
}

try {
  // Case 1: even 8, 3 rounds, no repeats — each name once per round, no partner twice.
  {
    const names = ["Ada", "Ben", "Cara", "Dan", "Eve", "Finn", "Gia", "Hugo"];
    const rows = await runCase({ roster: names.join("\n"), rounds: 3, seed: 42 });
    const perRoundOk = [1, 2, 3].every((r) => {
      const seen = rows.filter((x) => x.round === r).flatMap((x) => [x.a, x.b]);
      return seen.length === 8 && new Set(seen.map((s) => s.toLowerCase())).size === 8;
    });
    const pk = partners(rows);
    const noRepeatOk = new Set(pk).size === pk.length;
    measure("even8 once-per-round", perRoundOk, 8, "names", "each of 8 names appears exactly once in each of 3 rounds");
    measure("even8 no-repeat-partners", noRepeatOk, pk.length, "pairs", `${pk.length} pairings, all distinct across rounds`);
  }
  // Case 2: odd 7, 3 rounds, bye — 3 pairs + 1 bye per round, byes all different.
  {
    const names = ["Ada", "Ben", "Cara", "Dan", "Eve", "Finn", "Gia"];
    const rows = await runCase({ roster: names.join("\n"), rounds: 3, seed: 7, odd: "bye" });
    const byes = rows.filter((r) => r.b === "bye (sits out)").map((r) => r.a.toLowerCase());
    const byesOk = byes.length === 3 && new Set(byes).size === 3;
    const pk = partners(rows);
    const noRepeatOk = new Set(pk).size === pk.length;
    measure("odd7 rotating-bye", byesOk, byes.length, "byes", "3 byes, all different people");
    measure("odd7 no-repeat-partners", noRepeatOk, pk.length, "pairs", "no partner repeated across rounds");
  }
  // Case 3: keep-apart Ada–Ben, 4 rounds — never paired.
  {
    const names = ["Ada", "Ben", "Cara", "Dan", "Eve", "Finn"];
    const rows = await runCase({ roster: names.join("\n"), rounds: 4, seed: 11, exclusions: "Ada – Ben" });
    const apartOk = !rows.some((r) => [r.a, r.b].map((s) => s.toLowerCase()).sort().join("|") === "ada|ben");
    measure("keep-apart honoured", apartOk, 4, "rounds", "Ada and Ben never paired across 4 rounds");
  }
  // Case 4: locked Ada–Ben, 3 rounds — together every round.
  {
    const names = ["Ada", "Ben", "Cara", "Dan", "Eve", "Finn"];
    const rows = await runCase({ roster: names.join("\n"), rounds: 3, seed: 5, locked: "Ada – Ben" });
    const lockedOk = [1, 2, 3].every((r) => rows.some((x) => x.round === r && [x.a, x.b].map((s) => s.toLowerCase()).sort().join("|") === "ada|ben"));
    measure("locked-pair honoured", lockedOk, 3, "rounds", "Ada–Ben together in every round");
  }
} catch (e) {
  measure("measure-run", false, 0, "error", String(e.message || e).slice(0, 160));
} finally {
  await browser.close();
}

const ok = measures.length > 0 && measures.every((m) => m.ok);
console.log(`MEASURE_SUMMARY ${JSON.stringify({ ok, count: measures.length })}`);
process.exit(ok ? 0 : 1);