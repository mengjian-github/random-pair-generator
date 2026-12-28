// The site's own real-use check. QA re-runs it with SHIPSITE_URL and SHIPSITE_BROWSER.
import { chromium, webkit } from "playwright";

const BASE = (process.env.SHIPSITE_URL || "").replace(/\/$/, "");
const BROWSER = (process.env.SHIPSITE_BROWSER || "chromium").toLowerCase();

const controls = [];
const downloads = [];
const overflow = [];
const consoleErrors = [];
const failedRequests = [];

function record(name, ok, detail) {
  controls.push({ name, ok, detail: String(detail ?? "").slice(0, 160) });
}
function isNotice(msg) {
  return /\[Report Only\]|report-only|Content-Security-Policy/i.test(msg);
}

async function attach(page) {
  page.on("console", (m) => {
    if (m.type() === "error" && !isNotice(m.text())) consoleErrors.push(m.text().slice(0, 200));
  });
  page.on("requestfailed", (r) => {
    if (r.url().startsWith(BASE)) failedRequests.push(`failed ${r.url()}`);
  });
  page.on("response", (r) => {
    if (r.url().startsWith(BASE) && r.status() >= 400) failedRequests.push(`${r.status()} ${r.url()}`);
  });
}

async function checkOverflow(page, label) {
  const w = await page.evaluate(() => ({
    doc: document.documentElement.scrollWidth,
    view: window.innerWidth,
  }));
  if (w.doc > w.view + 1) overflow.push(`${label}: ${w.doc} > ${w.view}`);
}

const ROSTER = [
  "Bea", "Sol", "Micah", "June", "Omar", "Tess", "Ana", "Ben", "Cara", "Dan",
  "Eli", "Fay", "Gus", "Hana", "Ivan", "Jo",
].join("\n");

async function runCore(page, label, width) {
  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  const root = page.locator('[data-capability="pair-generator"]').first();
  await root.waitFor({ state: "visible", timeout: 15000 });

  // Empty textarea must be the visible starting point.
  const ta = root.locator("textarea").first();
  const before = await ta.inputValue();
  record(`${label}:roster-empty`, before.trim() === "", before.trim() ? "prefilled" : "empty");

  await ta.fill(ROSTER);
  const counter = await root.locator("text=/\\b16\\b/").count();
  record(`${label}:live-count`, counter > 0, `${counter} matches of 16`);

  const gen = root.getByRole("button", { name: /generate pairs/i }).first();
  await gen.click();
  await page.waitForTimeout(900);
  const state = await root.getAttribute("data-state");
  const text = await root.innerText();
  record(`${label}:generate`, /number|round|pair/i.test(text) && text.trim().length > 20, `state=${state}`);

  // Result actions: copy, print, CSV.
  const copyBtn = root.getByRole("button", { name: /copy/i }).first();
  if (await copyBtn.count()) {
    await copyBtn.click();
    await page.waitForTimeout(300);
    const t = await root.innerText();
    record(`${label}:copy`, /copied/i.test(t), "copied label");
  } else {
    record(`${label}:copy`, false, "copy control missing");
  }

  const csvBtn = root.getByRole("button", { name: /csv/i }).first();
  if (await csvBtn.count()) {
    const [dl] = await Promise.all([
      page.waitForEvent("download", { timeout: 10000 }),
      csvBtn.click(),
    ]);
    const stream = await dl.createReadStream();
    let head = "";
    let bytes = 0;
    for await (const chunk of stream) {
      bytes += chunk.length;
      if (head.length < 64) head += chunk.toString("utf8");
    }
    const ok = bytes > 20 && /,/.test(head) && /Bea|Sol|Micah|Ana/.test(head);
    downloads.push({ name: `${label}-csv`, ok, type: "text/csv", bytes });
    record(`${label}:csv`, ok, `${bytes} bytes`);
  } else {
    record(`${label}:csv`, false, "csv control missing");
  }

  // Second round of generation (Generate again) keeps working.
  const again = root.getByRole("button", { name: /generate again/i }).first();
  if (await again.count()) {
    await again.click();
    await page.waitForTimeout(500);
    record(`${label}:regenerate`, (await root.getAttribute("data-state")) === "result", "state=result");
  }

  if (width === 1440) {
    const fits = await page.evaluate(() => {
      const r = document.querySelector('[data-capability="pair-generator"]');
      if (!r) return null;
      const rect = r.getBoundingClientRect();
      const actions = Array.from(r.querySelectorAll("button")).filter((b) => b.offsetParent !== null);
      const maxBottom = actions.reduce((m, b) => Math.max(m, b.getBoundingClientRect().bottom), rect.top);
      return { bottom: Math.max(rect.bottom, maxBottom), view: window.innerHeight };
    });
    record(`${label}:first-screen`, !!fits && fits.bottom <= fits.view + 2, JSON.stringify(fits));
  }
  await checkOverflow(page, `${label}:${width}`);
}

async function runPages(page, width) {
  for (const path of ["/contact/", "/privacy/", "/terms/", "/cookies/"]) {
    const res = await page.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
    const status = res ? res.status() : 0;
    const h1 = await page.locator("h1").first().count();
    record(`${width}:${path}`, status === 200 && h1 > 0, `status=${status} h1=${h1}`);
    await checkOverflow(page, `${path}:${width}`);
  }
  await page.goto(`${BASE}/contact/`, { waitUntil: "networkidle" });
  const form = page.locator("form[data-shipsite-contact]").first();
  if (await form.count()) {
    await form.locator('input[name="email"]').fill("check@example.com");
    await form.locator('textarea[name="message"]').fill("Automated verify-live check: does this message reach the site's own Worker?");
    await form.locator('button[type="submit"]').click();
    const statusLine = form.locator('[data-shipsite-status], [role="status"]').first();
    await statusLine.waitFor({ state: "visible", timeout: 15000 });
    let txt = "";
    for (let i = 0; i < 40; i++) {
      txt = (await statusLine.innerText()).trim();
      if (txt && !/sending/i.test(txt)) break;
      await page.waitForTimeout(500);
    }
    record(`${width}:contact-form`, /stored|thank/i.test(txt), txt.slice(0, 120));
  } else {
    record(`${width}:contact-form`, false, "no form[data-shipsite-contact]");
  }
}

const launcher = BROWSER === "webkit" ? webkit : chromium;
const browser = await launcher.launch();
const errors = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await attach(page);
  await runCore(page, "desktop", 1440);
  await runPages(page, 1440);
  await ctx.close();
} catch (e) {
  consoleErrors.push(`desktop run: ${e.message}`);
}

if (BROWSER === "chromium") {
  try {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    const page = await ctx.newPage();
    await attach(page);
    await runCore(page, "phone", 390);
    await runPages(page, 390);
    await ctx.close();
  } catch (e) {
    consoleErrors.push(`phone run: ${e.message}`);
  }
}

await browser.close();

const failed =
  controls.filter((c) => !c.ok).length +
  downloads.filter((d) => !d.ok).length +
  overflow.length +
  consoleErrors.length +
  failedRequests.length;

const summary = {
  controls,
  downloads,
  overflow,
  consoleErrors,
  failedRequests,
};
console.log("VERIFY_LIVE " + JSON.stringify(summary));
process.exit(failed === 0 ? 0 : 1);
