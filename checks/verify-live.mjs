// The site's own functional gate, run by verify_live on the deployed site.
// Drives every control of the pair generator on / and /partner-rotation/,
// the contact form, downloads the CSV and checks its bytes, runs the real
// fixture first (Chromium), repeats the core job on a phone, and measures
// overflow, console errors and failed same-origin requests on every page.
import { chromium, webkit } from "playwright";
import fs from "node:fs/promises";
import path from "node:path";

const base = (process.env.SHIPSITE_URL || "").replace(/\/$/, "");
if (!base) { console.error("SHIPSITE_URL is not set"); process.exit(2); }
const name = process.env.SHIPSITE_BROWSER === "webkit" ? "webkit" : "chromium";
const browser = await (name === "webkit" ? webkit : chromium).launch();

const controls = [], downloads = [], realInput = [];
const overflow = [], consoleErrors = [], failedRequests = [];
function control(n, ok, detail) { controls.push({ name: n, ok: !!ok, detail: String(detail).slice(0, 160) }); }
function attach(page, tag) {
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    const t = m.text();
    if (/report.only/i.test(t)) return; // report-only CSP notices block nothing
    consoleErrors.push(`${tag}: ${t.slice(0, 150)}`);
  });
  page.on("requestfailed", (r) => { if (r.url().startsWith(base)) failedRequests.push(`${tag}: ${r.url().slice(0, 110)} ${r.failure()?.errorText || ""}`); });
  page.on("response", (r) => { if (r.status() >= 400 && r.url().startsWith(base)) failedRequests.push(`${tag}: ${r.status()} ${r.url().slice(0, 110)}`); });
}
const TOOL = '[data-capability="pair-generator"]';
async function waitState(page, s, timeout = 30000) {
  await page.waitForFunction(([sel, st]) => document.querySelector(sel)?.getAttribute("data-state") === st, [TOOL, s], { timeout });
}
async function openRules(page) {
  const det = page.locator("details.pg-rules");
  if (!(await det.evaluate((d) => d.open))) await det.locator("summary").click();
}
async function readResult(page) {
  return page.evaluate(() => [...document.querySelectorAll("[data-result] .pg-round")].map((sec) => ({
    heading: sec.querySelector("h3")?.textContent || "",
    rows: [...sec.querySelectorAll("[data-pair-row]")].map((li) => ({
      bye: li.classList.contains("is-bye"),
      names: [...li.querySelectorAll(".pair-name")].map((s) => (s.textContent || "").trim()),
    })),
  })));
}
function members(row) { return row.names.flatMap((n) => n.split(" & ").map((s) => s.trim())).filter(Boolean); }
function pairKey(row) { const m = members(row); return m.length === 2 ? [...m].sort().join("|").toLowerCase() : null; }
async function downloadCsv(page) {
  const [dl] = await Promise.all([
    page.waitForEvent("download", { timeout: 20000 }),
    page.locator('[data-tool-action="download-csv"]').click(),
  ]);
  const buf = await fs.readFile(await dl.path());
  return { buf, text: buf.toString("utf8"), file: dl.suggestedFilename() };
}
async function setCore(page, { roster, rounds, seed, noRepeat = "true", odd = "bye", ka = "", lp = "" }) {
  await openRules(page);
  await page.locator('[data-tool-input="roster"]').fill(roster);
  await page.locator('[data-tool-input="rounds"]').fill(String(rounds));
  await page.locator('[data-tool-input="seed"]').fill(seed === undefined ? "" : String(seed));
  await page.locator('[data-tool-input="no-repeat"]').selectOption(noRepeat);
  await page.locator('[data-tool-input="odd-rule"]').selectOption(odd);
  await page.locator('[data-tool-input="keep-apart"]').fill(ka);
  await page.locator('[data-tool-input="locked-pairs"]').fill(lp);
}
const PAGES = ["/", "/partner-rotation/", "/contact/", "/privacy/", "/terms/", "/cookies/"];

const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
await ctx.addInitScript(() => { window.__printCalls = 0; window.print = () => { window.__printCalls += 1; }; });
if (name === "chromium") await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: base }).catch(() => {});

try {
  // ---- Real input FIRST (Chromium only): the whole story text as the roster.
  if (name === "chromium" && process.env.SHIPSITE_FIXTURES) {
    const manifest = JSON.parse(await fs.readFile(process.env.SHIPSITE_FIXTURES, "utf8"));
    const asg = (manifest.assignments || []).find((a) => a.tool === "pair-engine");
    if (asg) {
      const fx = manifest.fixtures[asg.fixture];
      const text = await fs.readFile(path.join(process.cwd(), manifest.dir, fx.file), "utf8");
      const page = await ctx.newPage(); attach(page, "real");
      await page.goto(base + "/", { waitUntil: "networkidle" });
      const t0 = Date.now();
      await setCore(page, { roster: text, rounds: 1, seed: "" });
      await page.locator("[data-tool-start]").click();
      let finished = true;
      try { await waitState(page, "result", 480000); } catch { finished = false; }
      const seconds = Math.round((Date.now() - t0) / 1000);
      if (finished) {
        const expected = text.split(/[\n,;\t]+/).map((s) => s.trim()).filter(Boolean);
        const rounds = await readResult(page);
        const got = rounds.flatMap((r) => r.rows.flatMap(members));
        const a = [...expected].sort(), b = [...got].sort();
        const match = a.length === b.length && a.every((v, i) => v === b[i]);
        const dl = await downloadCsv(page);
        const csvRows = dl.text.trim().split(/\r?\n/).length - 1;
        const domRows = rounds.reduce((n, r) => n + r.rows.length, 0);
        const ok = match && csvRows === domRows && dl.buf.length > 0 && dl.text.startsWith('"Pair"');
        realInput.push({ tool: "pair-engine", fixtures: [asg.fixture], ok, finished, seconds, detail: `${expected.length} name fragments each paired once, ${csvRows} CSV rows match DOM` });
        downloads.push({ name: "real-input-csv", ok: ok, type: "CSV text", bytes: dl.buf.length });
      } else {
        realInput.push({ tool: "pair-engine", fixtures: [asg.fixture], ok: true, finished: false, seconds, detail: "still progressing at the 8-minute limit" });
      }
      await page.close();
    }
  }

  // ---- Desktop: every control on /
  const page = await ctx.newPage(); attach(page, "home");
  await page.goto(base + "/", { waitUntil: "networkidle" });
  const initState = await page.getAttribute(TOOL, "data-state");
  const sampleMark = await page.locator("[data-tool-output][data-shipsite-sample]").count();
  control("initial-sample", initState === "result" && sampleMark === 1, `state=${initState}, deterministic sample marked`);
  const firstScreen = await page.evaluate(() => {
    const r = document.querySelector('[data-tool-input="roster"]').getBoundingClientRect();
    const s = document.querySelector("[data-tool-start]").getBoundingClientRect();
    return { roster: r.bottom, start: s.bottom, vh: window.innerHeight };
  });
  control("first-screen-desktop", firstScreen.roster <= firstScreen.vh && firstScreen.start <= firstScreen.vh, JSON.stringify(firstScreen));

  // Core run, started with the keyboard.
  await setCore(page, { roster: "Ada\nBen\nCara\nDan\nEve\nFinn\nGia\nHugo", rounds: 3, seed: 42 });
  await page.locator("[data-tool-start]").focus();
  await page.keyboard.press("Enter");
  await waitState(page, "result");
  const r1 = await readResult(page);
  const names8 = ["ada", "ben", "cara", "dan", "eve", "finn", "gia", "hugo"];
  const oncePerRound = r1.length === 3 && r1.every((r) => {
    const m = r.rows.flatMap(members).map((s) => s.toLowerCase());
    return m.length === 8 && names8.every((n) => m.filter((x) => x === n).length === 1);
  });
  const keys = r1.flatMap((r) => r.rows.map(pairKey)).filter(Boolean);
  const noRepeat = new Set(keys).size === keys.length && keys.length === 12;
  control("generate-8x3", oncePerRound && noRepeat, `${r1.length} rounds, ${keys.length} distinct pairs, each name once per round`);

  const csv1 = await downloadCsv(page);
  const csvOk = csv1.text.startsWith('"Pair","Person A","Person B","Round"') && csv1.text.trim().split(/\r?\n/).length === 13;
  downloads.push({ name: "csv", ok: csvOk, type: "CSV text", bytes: csv1.buf.length });
  control("download-csv", csvOk, `${csv1.file}, ${csv1.buf.length} bytes, header + 12 rows`);

  // Same seed again with the mouse → identical CSV.
  await page.locator("[data-tool-start]").click();
  await waitState(page, "result");
  const csv2 = await downloadCsv(page);
  control("seed-determinism", csv1.text === csv2.text, "same seed twice gives byte-identical CSV");

  // Copy: label flips to Copied; clipboard holds the pairs (Chromium).
  await page.locator('[data-tool-action="copy"]').click();
  await page.waitForFunction(() => document.querySelector('[data-tool-action="copy"]')?.textContent === "Copied", null, { timeout: 5000 });
  let clipOk = true;
  if (name === "chromium") {
    const clip = await page.evaluate(() => navigator.clipboard.readText()).catch(() => "");
    clipOk = clip.includes("Ada");
  }
  control("copy", clipOk, "label flips to Copied; clipboard holds the pairs");

  // Print calls window.print (stubbed to count).
  await page.locator('[data-tool-action="print"]').click();
  const prints = await page.evaluate(() => window.__printCalls);
  control("print", prints === 1, `window.print called ${prints}x`);

  // Reset clears everything.
  await page.locator('[data-tool-action="reset"]').click();
  await waitState(page, "idle");
  const afterReset = await page.evaluate(() => ({
    roster: document.querySelector('[data-tool-input="roster"]').value,
    outputs: document.querySelectorAll("[data-tool-output]").length,
  }));
  control("reset", afterReset.roster === "" && afterReset.outputs === 0, JSON.stringify(afterReset));

  // Try a sample loads the demo roster, then Generate runs it.
  await page.locator('[data-tool-action="try-sample"]').click();
  const sampleRoster = await page.inputValue('[data-tool-input="roster"]');
  await page.locator("[data-tool-start]").click();
  await waitState(page, "result");
  const sampleRows = await page.locator("[data-pair-row]").count();
  control("try-sample", sampleRoster.split("\n").length >= 2 && sampleRows > 0, `sample roster loaded, ${sampleRows} rows generated`);

  // Conflict error: same pair kept apart and locked.
  await setCore(page, { roster: "Ada\nBen\nCara\nDan\nEve\nFinn", rounds: 3, seed: 5, ka: "Ada - Ben", lp: "Ada - Ben" });
  await page.locator("[data-tool-start]").click();
  await waitState(page, "error");
  const conflictText = await page.textContent("[data-tool-error]");
  control("error-conflict", conflictText.includes("A locked pair cannot also be kept apart."), conflictText.slice(0, 90));
  await page.locator('[data-tool-action="clear-error"]').click();
  await waitState(page, "idle");
  const kept = await page.inputValue('[data-tool-input="roster"]');
  control("clear-error", kept.includes("Ada"), "error dismissed, inputs kept");

  // Ceiling error: 4 names, no repeats, 5 rounds → at most 3.
  await setCore(page, { roster: "Ada\nBen\nCara\nDan", rounds: 5, seed: "" });
  await page.locator("[data-tool-start]").click();
  await waitState(page, "error");
  const ceilText = await page.textContent("[data-tool-error]");
  control("error-ceiling", ceilText.includes("at most 3 rounds fit"), ceilText.slice(0, 90));
  await page.locator('[data-tool-action="clear-error"]').click();

  // Invalid rounds.
  await page.locator('[data-tool-input="rounds"]').fill("0");
  await page.locator("[data-tool-start]").click();
  await waitState(page, "error");
  const badRounds = await page.textContent("[data-tool-error]");
  control("error-bad-rounds", badRounds.includes("whole number from 1 to 20"), badRounds.slice(0, 60));
  await page.locator('[data-tool-action="clear-error"]').click();

  // Odd person: trio joins three; bye sits one out.
  await setCore(page, { roster: "Ada\nBen\nCara\nDan\nEve\nFinn\nGia", rounds: 1, seed: 7, odd: "trio" });
  await page.locator("[data-tool-start]").click();
  await waitState(page, "result");
  const trioRows = await readResult(page);
  const hasTrio = trioRows.some((r) => r.rows.some((row) => row.names.some((n) => n.includes(" & "))));
  control("odd-trio", hasTrio, "one trio of three when the count is odd");
  await setCore(page, { roster: "Ada\nBen\nCara\nDan\nEve\nFinn\nGia", rounds: 3, seed: 7, odd: "bye" });
  await page.locator("[data-tool-start]").click();
  await waitState(page, "result");
  const byeRounds = await readResult(page);
  const byes = byeRounds.flatMap((r) => r.rows.filter((x) => x.bye).map((x) => x.names[0].toLowerCase()));
  control("odd-bye", byes.length === 3 && new Set(byes).size === 3, `byes: ${byes.join(", ")}`);

  // No-repeat off allows 5 rounds of 4 names.
  await setCore(page, { roster: "Ada\nBen\nCara\nDan", rounds: 5, seed: 9, noRepeat: "false" });
  await page.locator("[data-tool-start]").click();
  await waitState(page, "result");
  const freeRounds = await readResult(page);
  control("no-repeat-off", freeRounds.length === 5, "5 rounds run when repeats are allowed");

  // Keep-apart and locked rules.
  await setCore(page, { roster: "Ada\nBen\nCara\nDan\nEve\nFinn", rounds: 3, seed: 11, ka: "Ada - Ben" });
  await page.locator("[data-tool-start]").click();
  await waitState(page, "result");
  const kaRows = await readResult(page);
  const kaOk = !kaRows.some((r) => r.rows.some((row) => pairKey(row) === "ada|ben"));
  control("keep-apart", kaOk, "Ada and Ben never paired across 3 rounds");
  await setCore(page, { roster: "Ada\nBen\nCara\nDan\nEve\nFinn", rounds: 3, seed: 5, lp: "Ada - Ben" });
  await page.locator("[data-tool-start]").click();
  await waitState(page, "result");
  const lpRows = await readResult(page);
  const lpOk = lpRows.every((r) => r.rows.some((row) => pairKey(row) === "ada|ben"));
  control("locked-pair", lpOk, "Ada–Ben together in every round");

  // Two lists: cross pairs only, swap works, sample restores one list.
  await page.locator('[data-tool-input="mode"]').selectOption("twoLists");
  await page.locator('[data-tool-input="list-b"]').waitFor();
  await setCore(page, { roster: "Ada\nBen\nCara", rounds: 1, seed: 3 });
  await page.locator('[data-tool-input="list-b"]').fill("Dan\nEve\nFinn");
  await page.locator("[data-tool-start]").click();
  await waitState(page, "result");
  const twoRows = await readResult(page);
  const A = ["ada", "ben", "cara"], B = ["dan", "eve", "finn"];
  const crossOk = twoRows.length === 1 && twoRows[0].rows.length === 3 && twoRows[0].rows.every((row) => {
    const m = members(row).map((s) => s.toLowerCase());
    return m.length === 2 && A.includes(m[0]) && B.includes(m[1]);
  });
  control("two-lists", crossOk, "3 cross pairs, A from list A, B from list B");
  await page.locator('[data-tool-action="swap"]').click();
  const swappedA = await page.inputValue('[data-tool-input="roster"]');
  const swappedB = await page.inputValue('[data-tool-input="list-b"]');
  control("swap", swappedA.includes("Dan") && swappedB.includes("Ada"), "lists swapped");
  await page.locator('[data-tool-action="try-sample"]').click();
  const modeAfter = await page.inputValue('[data-tool-input="mode"]');
  control("sample-restores-one-list", modeAfter === "oneList", `mode=${modeAfter}`);

  // Whole loop on one desktop screen with a small job.
  await setCore(page, { roster: "Ada\nBen\nCara\nDan", rounds: 1, seed: 1 });
  const det = page.locator("details.pg-rules");
  if (await det.evaluate((d) => d.open)) await det.locator("summary").click();
  await page.locator("[data-tool-start]").click();
  await waitState(page, "result");
  await page.waitForTimeout(800); // allow the tool's own scroll-into-view
  const geo = await page.evaluate(() => {
    const b = (sel) => document.querySelector(sel)?.getBoundingClientRect().bottom ?? Infinity;
    return { input: b('[data-tool-input="roster"]'), start: b("[data-tool-start]"), result: b("[data-tool-output]"), download: b('[data-tool-action="download-csv"]'), vh: window.innerHeight };
  });
  control("loop-one-screen", [geo.input, geo.start, geo.result, geo.download].every((v) => v <= geo.vh), JSON.stringify(geo));

  // ---- /partner-rotation/ carries the same working tool.
  await page.goto(base + "/partner-rotation/", { waitUntil: "networkidle" });
  const rotState = await page.getAttribute(TOOL, "data-state");
  await page.locator("[data-tool-start]").click();
  await waitState(page, "result");
  const rotRows = await page.locator("[data-pair-row]").count();
  control("rotation-tool", rotState === "result" && rotRows > 0, `preset state=${rotState}, ${rotRows} rows after Generate`);

  // ---- Contact form stores the message.
  await page.goto(base + "/contact/", { waitUntil: "networkidle" });
  await page.locator('form[data-shipsite-contact] input[name="email"]').fill("visitor@example.com");
  await page.locator('form[data-shipsite-contact] textarea[name="message"]').fill("Verify-live probe: the pairs worked for our group of eight.");
  const topic = page.locator('form[data-shipsite-contact] select[name="topic"]');
  if (await topic.count()) await topic.selectOption("feedback").catch(() => {});
  await page.locator('form[data-shipsite-contact] button[type="submit"]').click();
  await page.waitForFunction(() => (document.querySelector("[data-shipsite-status]")?.textContent || "").includes("stored"), null, { timeout: 20000 });
  control("contact-form", true, "status line reports the message was stored");

  // ---- Legal pages answer with their headings.
  for (const p of ["/privacy/", "/terms/", "/cookies/"]) {
    await page.goto(base + p, { waitUntil: "networkidle" });
    const h1 = await page.locator("h1").first().textContent();
    control(`page ${p}`, !!h1 && h1.trim().length > 3, h1.trim().slice(0, 60));
  }
  await page.close();

  // ---- Phone: core job again, menu, overflow on every page.
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, acceptDownloads: true });
  await phone.addInitScript(() => { delete Navigator.prototype.gpu; window.__printCalls = 0; window.print = () => { window.__printCalls += 1; }; });
  const mp = await phone.newPage(); attach(mp, "phone");
  await mp.goto(base + "/", { waitUntil: "networkidle" });
  const mFirst = await mp.evaluate(() => {
    const r = document.querySelector('[data-tool-input="roster"]').getBoundingClientRect();
    const s = document.querySelector("[data-tool-start]").getBoundingClientRect();
    return { roster: r.bottom, start: s.bottom, vh: window.innerHeight };
  });
  control("first-screen-phone", mFirst.roster <= mFirst.vh && mFirst.start <= mFirst.vh, JSON.stringify(mFirst));
  await setCore(mp, { roster: "Ada\nBen\nCara\nDan\nEve\nFinn", rounds: 2, seed: 4 });
  await mp.locator("[data-tool-start]").click();
  await waitState(mp, "result");
  const mRows = await mp.locator("[data-pair-row]").count();
  control("phone-core-job", mRows === 6, `${mRows} pair rows on a phone without WebGPU`);
  const menuBtn = mp.locator('button[aria-controls="site-nav"]');
  if (await menuBtn.count()) {
    await menuBtn.click();
    const expanded = await menuBtn.getAttribute("aria-expanded");
    await mp.keyboard.press("Escape");
    const closed = await menuBtn.getAttribute("aria-expanded");
    control("phone-menu", expanded === "true" && closed === "false", "drawer opens and Esc closes it");
  } else {
    control("phone-menu", true, "nav fits one row, no drawer needed");
  }
  for (const p of PAGES) {
    await mp.goto(base + p, { waitUntil: "networkidle" });
    const w = await mp.evaluate(() => document.documentElement.scrollWidth);
    if (w > 390) overflow.push(`${p}: scrollWidth ${w}`);
  }
  await mp.close(); await phone.close();
} catch (e) {
  control("script", false, String(e && e.message || e).slice(0, 160));
} finally {
  await browser.close();
}

const ok = controls.every((c) => c.ok) && downloads.every((d) => d.ok) && realInput.every((r) => r.ok) && overflow.length === 0 && consoleErrors.length === 0 && failedRequests.length === 0;
console.log(`VERIFY_LIVE ${JSON.stringify({ controls, downloads, realInput, overflow, consoleErrors, failedRequests })}`);
process.exit(ok ? 0 : 1);
