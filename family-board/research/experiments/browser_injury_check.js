// Run 13: the injury-report line, the Questionable switch and the player list, in a real browser at phone size.
// dfs1 = a data file with no report week (older file), dfs2 = this week's report on hand, dfs3 = last week's.
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const ROOT = process.env.ROOT, TYPES = { ".html": "text/html", ".json": "application/json", ".js": "text/javascript", ".css": "text/css", ".png": "image/png" };
const serve = (ctx) => ctx.route("http://app.local/**", (route) => { const f = path.join(ROOT, decodeURIComponent(new (require("url").URL)(route.request().url()).pathname)); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, body: "not found" }); return route.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || "application/octet-stream", body: fs.readFileSync(f) }); });
const res = []; const check = (n, ok, d = "") => { res.push(!!ok); console.log((ok ? "PASS " : "FAIL ") + n + (d ? " — " + String(d).slice(0, 420) : "")); };
const open = async (ctx, dir, slateRe) => { const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(String(e))); p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|favicon/.test(m.text())) errs.push(m.text()); });
  await p.goto(`http://app.local/${dir}/index.html#home`); await p.waitForSelector("#main-nav button"); await p.click("#main-nav button:has-text('DFS')"); await p.waitForSelector("[data-testid=dfs-slate]");
  await p.click("[data-testid=dfs-slate] [role=combobox]"); await p.getByRole("option", { name: slateRe }).first().click(); await p.waitForSelector("[data-testid=dfs-slate-summary]"); return { p, errs }; };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }); await serve(ctx);
  // this week's report
  let { p, errs } = await open(ctx, "dfs2", /Classic · Main/);
  const line = await p.textContent("[data-testid=dfs-inj-line]");
  check("this week's report: the line names the week and who was left out", /Injury report: Week 12 \(this week's\)\. Left out as Out or Doubtful: [A-Z]/.test(line), line.slice(0, 300));
  check("the Questionable switch is on, with the measured numbers beside it", await p.isChecked("[data-testid=dfs-qcut]") && /Counted at 70%: [A-Z]/.test(line) && /played 77% of the time and scored 69%/.test(line), (line.match(/Counted at 70%[^.]*\./) || [""])[0]);
  const with70 = await p.textContent("[data-testid=dfs-slate-summary]");
  await p.click("[data-testid=dfs-pool-toggle]"); await p.waitForSelector("[data-testid=dfs-pool-list]");
  const find = async (q) => { await p.getByLabel("Find a player or team").fill(q); return p.textContent("[data-testid=dfs-pool-list]"); };
  const list = (await find("Tee Higgins")) + (await find("Bhayshul Tuten"));
  check("the player list shows the discount with the number before it, and the Out players with the report as the reason", /Questionable this week: counted at 70% \(\d+\.\d before\)/.test(list) && /on this week's injury report: left out/.test(list), (list.match(/Questionable this week: counted at 70% \(\d+\.\d before\)/) || [""])[0]);
  await p.click("[data-testid=dfs-qcut]"); const line2 = await p.textContent("[data-testid=dfs-inj-line]"), list2 = (await find("Tee Higgins")) + (await find("Bhayshul Tuten"));
  check("switching it off: nobody is discounted, the players keep their flag, Out stays out", !(await p.isChecked("[data-testid=dfs-qcut]")) && !/Counted at 70%:/.test(line2) && /Questionable this week \(not discounted: the switch is off\)/.test(list2) && !/counted at 70% \(/.test(list2) && /on this week's injury report: left out/.test(list2));
  check("the count of projected players is unchanged by the switch (only Out and Doubtful leave)", with70 === (await p.textContent("[data-testid=dfs-slate-summary]")));
  const wide = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1); check("no sideways scroll at phone width", !wide);
  await p.locator("[data-testid=dfs-inj-line]").scrollIntoViewIfNeeded(); await p.screenshot({ path: process.env.OUT + "/inj_phone.png", fullPage: false });
  check("no page errors (this week's report)", errs.length === 0, errs.join(" | ")); await p.close();
  // last week's report
  ({ p, errs } = await open(ctx, "dfs3", /Classic · Main/)); const st = await p.textContent("[data-testid=dfs-inj-line]");
  check("last week's report: said plainly, nobody removed or discounted, no switch", /Injury report on hand: Week 11, not this week's\. Week 12's report is not in yet, so nobody is removed or discounted on it\. \d+ players? on this slate carr/.test(st) && (await p.$("[data-testid=dfs-qcut]")) === null, st.slice(0, 300));
  await p.click("[data-testid=dfs-pool-toggle]"); await p.waitForSelector("[data-testid=dfs-pool-list]"); await p.getByLabel("Find a player or team").fill("Bhayshul Tuten"); const list3 = await p.textContent("[data-testid=dfs-pool-list]");
  check("each status says which week it is from", /listed (Out|Questionable|Doubtful) in Week 11; no report yet for Week 12/.test(list3) && !/left out/.test(list3) && !/counted at 70%/.test(list3), (list3.match(/listed [A-Za-z]+ in Week 11; no report yet for Week 12/) || [""])[0]);
  check("no page errors (last week's report)", errs.length === 0, errs.join(" | ")); await p.close();
  // an older data file with no report week: as before
  ({ p, errs } = await open(ctx, "dfs1", /Classic · Main/)); check("a data file from before the week was recorded shows no injury line and removes nobody on it", (await p.$("[data-testid=dfs-inj-line]")) === null && (await p.$("[data-testid=dfs-qcut]")) === null);
  check("no page errors (older file)", errs.length === 0, errs.join(" | "));
  console.log(`${res.filter(Boolean).length} of ${res.length} checks passed`); await b.close(); process.exit(res.every(Boolean) ? 0 : 1);
})().catch((e) => { console.error("FAILED", e); process.exit(1); });
