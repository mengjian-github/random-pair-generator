# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
- 2026-12-29 · The pair generator keeps deterministic initial examples and real local random draws, and continues honouring locks, keep-apart rules, odd-person choices and remainders. — owner's words: "Retain deterministic initial examples and actual local random draws. Honour locks, keep-apart rules, odd-person choices and remainders." — why: These are the operator's standing decisions for how this generator behaves while the repair continues. (from owner)

## Never do
_(none yet)_

## Product decisions
- 2026-12-31 · The algorithm explainer lives at /random-pairing-algorithm/ (content/random-pairing-algorithm.json, AlgorithmPage.tsx); worker.mjs 301s the old placeholder /new-page and /new-page/ to it with the query preserved. Never r — why: Owner task moved the placeholder address to the planned keyword address; the old URL was already reported to search engines, so the 301 must stay (offline worker test: GET/HEAD 301, ?example=algorithm-8 kept, production redirect carries no noindex). (from run_238096c5-140)
- 2026-12-31 · The pair tool deliberately prefills a deterministic sample on load: / uses FIRST_SAMPLE (Ada…Hugo, 5 rounds, seed 20261228) and /partner-rotation/ uses Ava…Fran (5 rounds); both render a result marked data-shipsite-sampl — why: orq_m3lgvo / orq_rk5s33m1un (Met on live ver_ab045baf-94c) require keeping deterministic initial examples; PairGeneratorTool.tsx useState(computePresetResult(initialRoster ?? FIRST_SAMPLE, …)) implements it. A future run must not "fix" the prefill to empty inp (from run_cb9780c9-6e8)

## Open issues
- 2026-12-28 · 本站 render_draft 因站长关闭本月 Cloudflare 浏览器额度（cloud_browser_held）两轮均不可用；首屏以草稿＋self_check_draft 交付，像素验证留给构建/QA，不得声称已完成视觉渲染验证。 — why: owner_browser_unavailable 提示按 check_design 继续、不阻塞；草稿已两次通过无浏览器自检，契约 check_design 通过。 (from run_92893e41-ef1-design)

## Lessons
- 2026-12-31 · The site_chrome_contract checker renders SiteHeader plainly (no router context, no effects): keep SiteEvents and any mount-gated state out of SiteChrome.tsx; mount SiteEvents once in app/layout.tsx instead, and wrap useP — why: Empirically via the save-time oracle: with SiteEvents inside SiteHeader the brandLogo rule failed on every img form; removing it made the full-featured header pass (t3.29). Native pages use SiteChrome, not kit Layout, so the root-layout mount is the single mea (from run_cb9780c9-6e8)
- 2026-12-31 · In tool_specs acceptance cases, assertions are {"kind":"contains","value":"…"} — a "text" field is silently ignored, so error cases fail as "non-empty alone is insufficient". — why: check_design rejected both error cases until every assertion's field was renamed from text to value, matching the guide's compress example; then the contract passed. (from run_2d32ce17-a2a)
