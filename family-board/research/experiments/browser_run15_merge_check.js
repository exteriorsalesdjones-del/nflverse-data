// Run 15 (Dec 4): after merging the other writer's published changes with run 14's, do their two features still work?
// "Build around players you pick" and "Check my own lineups", at phone width, on the Week 12 test data (dfs2).
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const D = require(path.join(__dirname, "../../artifact/dfs.js"));
const ROOT = process.env.ROOT, TYPES = { ".html": "text/html", ".json": "application/json", ".js": "text/javascript", ".css": "text/css", ".png": "image/png" };
const serve = (ctx) => ctx.route("http://app.local/**", (route) => { const f = path.join(ROOT, decodeURIComponent(new (require("url").URL)(route.request().url()).pathname)); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, body: "not found" }); return route.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || "application/octet-stream", body: fs.readFileSync(f) }); });
const res = []; const check = (n, ok, d = "") => { res.push(!!ok); console.log((ok ? "PASS " : "FAIL ") + n + (d ? " — " + String(d).slice(0, 420) : "")); };
const open = async (ctx, dir, slateRe) => { const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(String(e))); p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|favicon/.test(m.text())) errs.push(m.text()); });
  await p.goto(`http://app.local/${dir}/index.html#home`); await p.waitForSelector("#main-nav button"); await p.click("#main-nav button:has-text('DFS')"); await p.waitForSelector("[data-testid=dfs-slate]");
  await p.click("[data-testid=dfs-slate] [role=combobox]"); await p.getByRole("option", { name: slateRe }).first().click(); await p.waitForSelector("[data-testid=dfs-slate-summary]"); return { p, errs }; };
(async () => {
  // a legal single-game lineup made by the engine itself, to hand to "check my lineups" as typed text
  const R = ROOT + "/dfs2/data/", pj = JSON.parse(fs.readFileSync(R + "dfs.json", "utf8")), dk = JSON.parse(fs.readFileSync(R + "dfs_dk.json", "utf8")), src = dk.slates.find((s) => s.label === "LV @ CLE"), q = (v) => '"' + String(v).replace(/"/g, '""') + '"';
  const text = ["Position,Name + ID,Name,ID,Roster Position,Salary,Game Info,TeamAbbrev,AvgPointsPerGame,Status"].concat(src.players.map((r) => [r[2], q(r[1] + " (" + r[0] + ")"), q(r[1]), r[0], r[3], r[4], q(r[6]), r[5], r[8], r[7]].join(","))).join("\n");
  const sl = D.readSalaryFile(text), rl = D.rules("dk:" + sl.format), pool = D.buildPool(sl, pj, {}), one = await D.generate(pool, pj.model, { rules: rl, plan: ["balanced"], sims: 300, candidates: 80 });
  const lu = one.lineups[0], typed = "CPT " + lu.slots[0].player.name + ", " + lu.slots.slice(1).map((x) => x.player.name).join(", ");
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }); await serve(ctx);
  let { p, errs } = await open(ctx, "dfs2", /LV @ CLE/);
  await p.waitForSelector("[data-testid=dfs-mine-text]"); await p.fill("[data-testid=dfs-mine-text]", typed + "\nCPT Nobody Atall, " + lu.slots.slice(1).map((x) => x.player.name).join(", "));
  const read = await p.textContent("[data-testid=dfs-mine-read]"); check("check my lineups: a typed lineup is read, and one with an unknown name is reported", /1 complete lineup read, 1 with a problem/.test(read), read);
  await p.click("[data-testid=dfs-mine-go]"); await p.waitForSelector("[data-testid=dfs-mine-result]", { timeout: 180000 });
  const cards = await p.$$("[data-testid=dfs-mine-lineup]"), mine = await p.textContent("[data-testid=dfs-mine-result]");
  check("check my lineups: the lineup is scored with its captain and projection", cards.length >= 1 && mine.includes(lu.slots[0].player.name) && /proj/i.test(mine), mine.slice(0, 200));
  check("no page errors (check my lineups)", errs.length === 0, errs.join(" | ")); await p.close();
  // build around a player on the multi-game slate
  ({ p, errs } = await open(ctx, "dfs2", /Classic · Main/)); await p.waitForSelector("[data-testid=dfs-around]");
  const star = JSON.parse(fs.readFileSync(process.env.S + "/run14/back_names.json", "utf8")).wr;
  await p.fill("[data-testid=dfs-around-in]", star); await p.getByRole("option", { name: new RegExp(star) }).first().click();
  check("build around: the player is taken as a lock, and the score rule is not offered with a lock in place", (await p.textContent("[data-testid=dfs-around]")).includes(star) && (await p.$("[data-testid=dfs-score-rule]")) === null);
  await p.click("[data-testid=dfs-go]"); await p.waitForSelector("[data-testid=dfs-set]", { timeout: 300000 });
  const lineups = await p.$$eval("[data-testid=dfs-lineup]", (els) => els.map((e) => e.textContent)), head = await p.textContent("[data-testid=dfs-results], #results, body");
  check("build around: every lineup built has him, and the result says who it was built around", lineups.length === 5 && lineups.every((t) => t.includes(star)) && head.includes("Built around " + star), lineups.length + " lineups");
  const dv = await p.$("[data-testid=dfs-diversity]"); check("the set still reports how alike its lineups are (fixed limits)", !!dv && /limits: two lineups share at most/.test(await dv.textContent()), dv ? await dv.textContent() : "");
  const wide = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1); check("no sideways scroll at phone width", !wide);
  check("no page errors (build around)", errs.length === 0, errs.join(" | "));
  console.log(`${res.filter(Boolean).length} of ${res.length} checks passed`); await b.close(); process.exit(res.every(Boolean) ? 0 : 1);
})().catch((e) => { console.error("FAILED", e); process.exit(1); });
