// Run 15 (Dec 4): the merged build on the live Week 13 files as published this morning (dfs13), at phone width.
// Main slate and one single game: the slate loads, the injury line names Week 13, no "back from missed games" line
// (the published refresh code does not write the field yet), a default build of five works, and nothing errors.
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const ROOT = process.env.ROOT, TYPES = { ".html": "text/html", ".json": "application/json", ".js": "text/javascript", ".css": "text/css", ".png": "image/png" };
const serve = (ctx) => ctx.route("http://app.local/**", (route) => { const f = path.join(ROOT, decodeURIComponent(new (require("url").URL)(route.request().url()).pathname)); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, body: "not found" }); return route.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || "application/octet-stream", body: fs.readFileSync(f) }); });
const res = []; const check = (n, ok, d = "") => { res.push(!!ok); console.log((ok ? "PASS " : "FAIL ") + n + (d ? " — " + String(d).slice(0, 420) : "")); };
const open = async (ctx, dir, slateRe) => { const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(String(e))); p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|favicon/.test(m.text())) errs.push(m.text()); });
  await p.goto(`http://app.local/${dir}/index.html#home`); await p.waitForSelector("#main-nav button"); await p.click("#main-nav button:has-text('DFS')"); await p.waitForSelector("[data-testid=dfs-slate]");
  await p.click("[data-testid=dfs-slate] [role=combobox]"); const opts = await p.getByRole("option").allTextContents(); await p.getByRole("option", { name: slateRe }).first().click(); await p.waitForSelector("[data-testid=dfs-slate-summary]"); return { p, errs, opts }; };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }); await serve(ctx);
  let { p, errs, opts } = await open(ctx, "dfs13", /Classic · Main/);
  check("the slate list offers this weekend's slates", opts.length >= 19 && opts.some((o) => /DAL @ SEA/.test(o)) && opts.some((o) => /Sun-Mon/.test(o)), opts.length + " options");
  const sum = await p.textContent("[data-testid=dfs-slate-summary]"); check("the Main slate loads with its players and games", /\d+ players/.test(sum), sum.slice(0, 200));
  const inj = await p.$("[data-testid=dfs-inj-line]"), injT = inj ? await inj.textContent() : "";
  check("the injury line is for Week 13", /Week 13/.test(injT), injT.slice(0, 220));
  check("with no game status on the report yet, the line says statuses come on Friday afternoon and counts the site's own marks", /Teams give game statuses on Friday afternoon \(Saturday for a Monday game\), and a report without them names nobody/.test(injT) && /By the site's own marks in the salary list, \d+ players on this slate are left out and \d+ are marked questionable \(flagged, not discounted\)\./.test(injT), injT.slice(-260));
  check("no 'back from missed games' line (the published data has no such field yet)", (await p.$("[data-testid=dfs-back-line]")) === null);
  check("the other writer's two features are on the page", !!(await p.$("[data-testid=dfs-around]")) && !!(await p.$("[data-testid=dfs-mine-text]")));
  await p.click("[data-testid=dfs-go]"); await p.waitForSelector("[data-testid=dfs-set]", { timeout: 300000 });
  const n = (await p.$$("[data-testid=dfs-lineup]")).length, dv = await p.$("[data-testid=dfs-diversity]"), dvT = dv ? await dv.textContent() : "";
  check("a default build on the Main slate gives lineups and says how alike they are", n >= 1 && /How alike the lineups are/.test(dvT) && !/the players you put in every lineup aside/.test(dvT), n + " lineups; " + dvT);
  const wide = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1); check("no sideways scroll at phone width", !wide);
  check("no page errors (Main)", errs.length === 0, errs.join(" | ")); await p.screenshot({ path: process.env.OUT + "/wk13_main_phone.png", fullPage: false }); await p.close();
  ({ p, errs } = await open(ctx, "dfs13", /DAL @ SEA/));
  await p.click("[data-testid=dfs-go]"); await p.waitForSelector("[data-testid=dfs-set]", { timeout: 300000 });
  const n2 = (await p.$$("[data-testid=dfs-lineup]")).length, t2 = await p.textContent("[data-testid=dfs-set]");
  check("a default build on a single game (DAL @ SEA, Monday) gives lineups", n2 >= 1, n2 + " lineups; " + t2.slice(0, 160));
  check("no page errors (single game)", errs.length === 0, errs.join(" | "));
  console.log(`${res.filter(Boolean).length} of ${res.length} checks passed`); await b.close(); process.exit(res.every(Boolean) ? 0 : 1);
})().catch((e) => { console.error("FAILED", e); process.exit(1); });
