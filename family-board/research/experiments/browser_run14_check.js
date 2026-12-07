// Run 14: the score-rule choice, the stack numbers, and the "back from missed games" line, in a real browser at phone size.
// dfs2 = Week 12 data with this week's injury report and two players marked as back from missed games.
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const ROOT = process.env.ROOT, TYPES = { ".html": "text/html", ".json": "application/json", ".js": "text/javascript", ".css": "text/css", ".png": "image/png" };
const serve = (ctx) => ctx.route("http://app.local/**", (route) => { const f = path.join(ROOT, decodeURIComponent(new (require("url").URL)(route.request().url()).pathname)); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, body: "not found" }); return route.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || "application/octet-stream", body: fs.readFileSync(f) }); });
const NM = JSON.parse(fs.readFileSync(process.env.S + "/run14/back_names.json", "utf8"));
const res = []; const check = (n, ok, d = "") => { res.push(!!ok); console.log((ok ? "PASS " : "FAIL ") + n + (d ? " — " + String(d).slice(0, 520) : "")); };
const open = async (ctx, dir, slateRe) => { const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(String(e))); p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|favicon/.test(m.text())) errs.push(m.text()); });
  await p.goto(`http://app.local/${dir}/index.html#home`); await p.waitForSelector("#main-nav button"); await p.click("#main-nav button:has-text('DFS')"); await p.waitForSelector("[data-testid=dfs-slate]");
  await p.click("[data-testid=dfs-slate] [role=combobox]"); await p.getByRole("option", { name: slateRe }).first().click(); await p.waitForSelector("[data-testid=dfs-slate-summary]"); return { p, errs }; };
const pickMode = async (p, name) => { await p.locator("[data-testid=dfs-mode]").locator("xpath=..").click(); await p.getByRole("option", { name }).first().click(); };
const build = async (p) => { await p.click("[data-testid=dfs-go]"); await p.waitForSelector("[data-testid=dfs-set]", { timeout: 240000 }); };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }); await serve(ctx);
  let { p, errs } = await open(ctx, "dfs2", /Classic · Main/);
  // back from missed games
  const back = await p.textContent("[data-testid=dfs-back-line]");
  check("back from missed games: the line names the players with the week they last played", back.includes(NM.rb + " (last played Week 9, missed 2)") && back.includes(NM.wr + " (last played Week 10, missed 1)") && !/Tee Higgins/.test(back), back.slice(0, 200));
  check("it gives the measured numbers and says nothing is reduced", /scored 72 to 78% of their usual points, against 90% for players who had not missed \(354 player-weeks, a small sample\)\. Shown as a flag only: their projections are not reduced\./.test(back));
  await p.click("[data-testid=dfs-pool-toggle]"); await p.waitForSelector("[data-testid=dfs-pool-list]");
  const find = async (q) => { await p.getByLabel("Find a player or team").fill(q); return p.textContent("[data-testid=dfs-pool-list]"); };
  const g = await find(NM.rb), h = await find(NM.wr), out = await find("Tee Higgins");
  check("the player list carries the flag on each of them: two missed games and no report listing is left out (Dec 7 rule), one missed game is a flag only; a flagged player who is out keeps his flag", /has not played since Week 9 \(missed his team's last 2 games\) and is not on this week's injury report: left out/.test(g) && /has not played since Week 10 \(missed his team's last game\); no number applied/.test(h) && /has not played since Week 10/.test(out), (g.match(/has not played[^;]*: left out/) || [""])[0] + " | " + (h.match(/has not played[^;]*; no number applied/) || [""])[0]);
  await p.getByLabel("Find a player or team").fill(""); await p.click("[data-testid=dfs-pool-toggle]");
  // set it yourself: the stack numbers and the score-rule choice
  await pickMode(p, /I'll set goal and risk/);
  const st = await p.textContent("[data-testid=dfs-stack-measured]");
  check("the stack option shows the measured numbers", /Measured on real results \(101 weeks, 2021-2026\)/.test(st) && /no stack 0\.75%, quarterback \+ 1 0\.93%, quarterback \+ 2 1\.19%, \+ 1 and an opponent 1\.02%, \+ 2 and an opponent 1\.32%/.test(st) && /not in a real contest/.test(st) && /0\.4 to 0\.95 points for \+ 1 and 1\.1 to 3\.7 for \+ 2/.test(st), st.slice(0, 160));
  const rule = await p.$("[data-testid=dfs-score-rule]");
  check("five lineups in a tournament on a multi-game slate: the score rule is offered, switched off", !!rule && !(await p.isChecked("[data-testid=dfs-score-rule-switch]")) && /a choice, off by default/.test(await rule.textContent()) && /level on the main slate/.test(await rule.textContent()) && /One player can then be in all five lineups/.test(await rule.textContent()));
  const sharedBox = p.locator("[data-testid=dfs-max-shared]").locator("xpath=.."), expBox = p.locator("[data-testid=dfs-max-exp]").locator("xpath=..");
  check("the two limits show what Automatic means", /Automatic \(6 of 9\)/.test(await sharedBox.textContent()) && /Automatic \(4 of 5\)/.test(await expBox.textContent()), (await sharedBox.textContent()) + " | " + (await expBox.textContent()));
  await build(p); const d0 = await p.textContent("[data-testid=dfs-diversity]");
  check("default build: the result says how alike the lineups are and that the fixed limits applied", /any two share \d\.\d players on average and their simulated scores correlate -?0\.\d\d \(limits: two lineups share at most 6, one player is in at most 4\)/.test(d0), d0);
  const expo0 = await p.textContent("[data-testid=dfs-set]"); check("default build: no player is in all five", !/ 5\/5/.test(expo0), (expo0.match(/Player exposure:[^.]*\./) || [""])[0]);
  await p.click("[data-testid=dfs-score-rule-switch]");
  check("switching it on: the two limits are greyed out and say what replaced them, and the old result is cleared", /Replaced by the score rule/.test(await sharedBox.textContent()) && /Replaced by the score rule/.test(await expBox.textContent()) && (await p.locator("[data-testid=dfs-max-shared]").isDisabled()) && (await p.$("[data-testid=dfs-set]")) === null);
  await build(p); const d1 = await p.textContent("[data-testid=dfs-diversity]");
  check("built with the rule: the result says so", /their simulated scores correlate -?0\.\d\d \(rule: at most 0\.65, in place of the two fixed limits/.test(d1), d1);
  const wide = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1); check("no sideways scroll at phone width", !wide);
  await p.locator("[data-testid=dfs-score-rule]").scrollIntoViewIfNeeded(); await p.screenshot({ path: process.env.OUT + "/score_rule_phone.png", fullPage: false });
  // where it was not tested, it is not offered: four lineups
  await p.click("[data-testid=dfs-score-rule-switch]");
  check("no page errors (multi-game slate)", errs.length === 0, errs.join(" | ")); await p.close();
  ({ p, errs } = await open(ctx, "dfs2", /Showdown/)); await pickMode(p, /I'll set goal and risk/);
  check("a single game: the rule is not offered, and the limit reads 4 of 6", (await p.$("[data-testid=dfs-score-rule]")) === null && /Automatic \(4 of 6\)/.test(await p.locator("[data-testid=dfs-max-shared]").locator("xpath=..").textContent()) && (await p.$("[data-testid=dfs-stack-measured]")) === null);
  check("no page errors (single game)", errs.length === 0, errs.join(" | ")); await p.close();
  // an older data file: no flag, no line
  ({ p, errs } = await open(ctx, "dfs1", /Classic · Main/)); check("a data file without the new field shows no line", (await p.$("[data-testid=dfs-back-line]")) === null);
  check("no page errors (older file)", errs.length === 0, errs.join(" | "));
  console.log(`${res.filter(Boolean).length} of ${res.length} checks passed`); await b.close(); process.exit(res.every(Boolean) ? 0 : 1);
})().catch((e) => { console.error("FAILED", e); process.exit(1); });
