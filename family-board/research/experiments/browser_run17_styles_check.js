// Run 17 (Dec 4, evening): after merging the other session's second set of page changes ("build styles": Safe, Upside,
// All in, and "why each player") with runs 14 to 16, does the styles build still work, at phone width, on the Week 12
// test data (folder dfs2 under the test root), and do the run 14 to 16 additions still show beside it.
//   S=<scratch> ROOT=<test root> OUT=<folder for a screenshot> node research/experiments/browser_run17_styles_check.js
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const ROOT = process.env.ROOT, TYPES = { ".html": "text/html", ".json": "application/json", ".js": "text/javascript", ".css": "text/css", ".png": "image/png" };
const serve = (ctx) => ctx.route("http://app.local/**", (route) => { const f = path.join(ROOT, decodeURIComponent(new (require("url").URL)(route.request().url()).pathname)); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, body: "not found" }); return route.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || "application/octet-stream", body: fs.readFileSync(f) }); });
const res = []; const check = (n, ok, d = "") => { res.push(!!ok); console.log((ok ? "PASS " : "FAIL ") + n + (d ? " — " + String(d).slice(0, 420) : "")); };
const open = async (ctx, dir, slateRe) => { const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(String(e))); p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|favicon/.test(m.text())) errs.push(m.text()); });
  await p.goto(`http://app.local/${dir}/index.html#home`); await p.waitForSelector("#main-nav button"); await p.click("#main-nav button:has-text('DFS')"); await p.waitForSelector("[data-testid=dfs-slate]");
  await p.click("[data-testid=dfs-slate] [role=combobox]"); await p.getByRole("option", { name: slateRe }).first().click(); await p.waitForSelector("[data-testid=dfs-slate-summary]"); return { p, errs }; };
const pickMode = async (p, name) => { await p.locator("[data-testid=dfs-mode]").locator("xpath=..").click(); await p.getByRole("option", { name }).first().click(); };
const build = async (p) => { await p.click("[data-testid=dfs-go]"); await p.waitForSelector("[data-testid=dfs-set]", { timeout: 300000 }); };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }); await serve(ctx);
  // a single game
  let { p, errs } = await open(ctx, "dfs2", /LV @ CLE/); await pickMode(p, /Build styles/);
  check("single game: the styles box shows, and the score rule is not offered there", !!(await p.$("[data-testid=dfs-style-box]")) && (await p.$("[data-testid=dfs-score-rule]")) === null);
  await build(p);
  let n = (await p.$$("[data-testid=dfs-lineup]")).length, chips = await p.$$eval("[data-testid=dfs-style-chip]", (els) => els.map((e) => e.textContent)), why = await p.$$eval("[data-testid=dfs-why]", (els) => els.map((e) => e.textContent));
  check("single game: every lineup carries its style and says why each player is in it", n >= 1 && chips.length === n && why.length === n && why.every((t) => /Why each player/.test(t) && /Captain: scores 1\.5x/.test(t)), n + " lineups; " + chips.join(", "));
  let dv = await p.$("[data-testid=dfs-diversity]"); check("single game: the set still reports how alike its lineups are", !!dv && /How alike the lineups are/.test(await dv.textContent()), dv ? await dv.textContent() : "");
  check("no sideways scroll at phone width (single game)", !(await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)));
  check("no page errors (single game)", errs.length === 0, errs.join(" | ")); await p.screenshot({ path: process.env.OUT + "/styles_phone.png", fullPage: false }); await p.close();
  // a multi-game slate
  ({ p, errs } = await open(ctx, "dfs2", /Classic · Main/));
  check("multi-game: the injury line, the back-from-missed-games line and both of the other session's earlier features are there", !!(await p.$("[data-testid=dfs-inj-line]")) && !!(await p.$("[data-testid=dfs-back-line]")) && !!(await p.$("[data-testid=dfs-around]")) && !!(await p.$("[data-testid=dfs-mine-text]")));
  await pickMode(p, /Build styles/); check("multi-game: the styles box shows", !!(await p.$("[data-testid=dfs-style-box]")));
  await build(p); n = (await p.$$("[data-testid=dfs-lineup]")).length; chips = await p.$$eval("[data-testid=dfs-style-chip]", (els) => els.map((e) => e.textContent)); why = await p.$$eval("[data-testid=dfs-why]", (els) => els.map((e) => e.textContent));
  check("multi-game: five lineups, each with its style and its reasons", n === 5 && chips.length === 5 && why.length === 5 && why.every((t) => /Why each player/.test(t)), n + " lineups; " + chips.join(", "));
  dv = await p.$("[data-testid=dfs-diversity]"); check("multi-game: how alike the lineups are, under the fixed limits", !!dv && /limits: two lineups share at most/.test(await dv.textContent()), dv ? await dv.textContent() : "");
  // back to setting it yourself: the score-rule switch and the stack numbers are still offered
  await pickMode(p, /I'll set goal and risk/);
  check("set it yourself: the score-rule switch (off) and the measured stack numbers are still there", !!(await p.$("[data-testid=dfs-score-rule]")) && !(await p.isChecked("[data-testid=dfs-score-rule-switch]")) && /Measured on real results/.test(await p.textContent("[data-testid=dfs-stack-measured]")));
  check("no sideways scroll at phone width (multi-game)", !(await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)));
  check("no page errors (multi-game)", errs.length === 0, errs.join(" | "));
  console.log(`${res.filter(Boolean).length} of ${res.length} checks passed`); await b.close(); process.exit(res.every(Boolean) ? 0 : 1);
})().catch((e) => { console.error("FAILED", e); process.exit(1); });
