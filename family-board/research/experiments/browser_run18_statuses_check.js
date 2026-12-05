// Run 18 (Sat Dec 5, morning): the frozen page on Week 13 projections that carry the real game statuses published on
// Friday afternoon (made here with the merged refresh code; folder dfs13s under the test root). Phone width.
// Who must be left out and who is discounted is worked out with the engine from the same files, not typed in.
//   S=<scratch> ROOT=<test root> OUT=<folder for a screenshot> node research/experiments/browser_run18_statuses_check.js
// DIR names another folder under the test root (run 19: the live data after Saturday's refresh). LIVEPAGE=1 skips the two
// checks on sentences that exist only in the frozen, unpublished build, so the page that is live can be checked too.
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const D = require(path.join(__dirname, "../../artifact/dfs.js"));
const ROOT = process.env.ROOT, DIR = process.env.DIR || "dfs13s", LIVEPAGE = !!process.env.LIVEPAGE, TYPES = { ".html": "text/html", ".json": "application/json", ".js": "text/javascript", ".css": "text/css", ".png": "image/png" };
const serve = (ctx) => ctx.route("http://app.local/**", (route) => { const f = path.join(ROOT, decodeURIComponent(new (require("url").URL)(route.request().url()).pathname)); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, body: "not found" }); return route.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || "application/octet-stream", body: fs.readFileSync(f) }); });
const res = []; const check = (n, ok, d = "") => { res.push(!!ok); console.log((ok ? "PASS " : "FAIL ") + n + (d ? " — " + String(d).slice(0, 460) : "")); };
const open = async (ctx, dir, slateRe) => { const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(String(e))); p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|favicon/.test(m.text())) errs.push(m.text()); });
  await p.goto(`http://app.local/${dir}/index.html#home`); await p.waitForSelector("#main-nav button"); await p.click("#main-nav button:has-text('DFS')"); await p.waitForSelector("[data-testid=dfs-slate]");
  await p.click("[data-testid=dfs-slate] [role=combobox]"); await p.getByRole("option", { name: slateRe }).first().click(); await p.waitForSelector("[data-testid=dfs-slate-summary]"); return { p, errs }; };
(async () => {
  const R = ROOT + "/" + DIR + "/data/", pj = JSON.parse(fs.readFileSync(R + "dfs.json", "utf8")), dk = JSON.parse(fs.readFileSync(R + "dfs_dk.json", "utf8")), src = dk.slates.find((s) => s.label === "Main"), q = (v) => '"' + String(v).replace(/"/g, '""') + '"';
  const text = ["Position,Name + ID,Name,ID,Roster Position,Salary,Game Info,TeamAbbrev,AvgPointsPerGame,Status"].concat(src.players.map((r) => [r[2], q(r[1] + " (" + r[0] + ")"), q(r[1]), r[0], r[3], r[4], q(r[6]), r[5], r[8], r[7]].join(","))).join("\n");
  const pool = D.buildPool(D.readSalaryFile(text), pj, {}), P = pool.players, outs = P.filter((p) => p.outBy === "report"), cut = P.filter((p) => p.qCut), siteOnlyQ = outs.filter((p) => p.status === "Q");
  const back = P.filter((p) => p.miss && !p.out), siteOut = P.filter((p) => p.out && p.outBy === "site").length, siteQ = P.filter((p) => !p.out && !p.q && p.status === "Q").length;
  console.log(`from the files: ${outs.length} left out by the report (${siteOnlyQ.length} of them only marked Q by the site), ${cut.length} discounted, ${back.length} back from missed games and playable`);
  check("the test data carries real statuses", outs.length >= 5 && cut.length >= 5);   // how many of them the site still marks only Q is printed above; on Saturday's salary list it is none
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }); await serve(ctx);
  const { p, errs } = await open(ctx, DIR, /Classic · Main/);
  const inj = await p.textContent("[data-testid=dfs-inj-line]");
  check("the injury line names the week and the players left out as Out or Doubtful", /Injury report: Week 13 \(this week's\)\. Left out as Out or Doubtful: /.test(inj) && outs.slice(0, 6).every((x) => inj.includes(x.name)) && (outs.length <= 6 || inj.includes(`and ${outs.length - 6} more`)), inj.slice(0, 260));
  if (!LIVEPAGE) check("it no longer says statuses are still to come, and it counts the site's own marks", !/Teams give game statuses on Friday afternoon/.test(inj) && inj.includes(`By the site's own marks in the salary list, ${siteOut} players on this slate are left out and ${siteQ} are marked questionable (flagged, not discounted).`));
  check("the Questionable switch is on and lists who is counted at 70%", (await p.isChecked("[data-testid=dfs-qcut]")) && /Counted at 70%: /.test(inj) && cut.slice(0, 6).every((x) => inj.includes(x.name)), (inj.match(/Counted at 70%:[^.]*\./) || [""])[0]);
  const bl = await p.$("[data-testid=dfs-back-line]"), blT = bl ? await bl.textContent() : "";
  if (!LIVEPAGE) check("back from missed games: only players who can be played are named", back.length ? back.every((x) => blT.includes(x.name)) && outs.filter((x) => x.miss).every((x) => !blT.includes(x.name)) : bl === null, blT.slice(0, 220));
  await p.click("[data-testid=dfs-pool-toggle]"); await p.waitForSelector("[data-testid=dfs-pool-list]");
  const find = async (name) => { await p.getByLabel("Find a player or team").fill(name); return p.textContent("[data-testid=dfs-pool-list]"); };
  const o1 = siteOnlyQ[0] || outs[0], t1 = await find(o1.name); check(`a player the report lists Out${siteOnlyQ.length ? " but the site only marks Q" : ""} (${o1.name}) is shown as left out`, /Out on this week's injury report: left out/.test(t1), (t1.match(/[A-Za-z]+ on this week's injury report: left out/) || [""])[0]);
  const c1 = cut[0], t2 = await find(c1.name); check(`a Questionable player (${c1.name}) is shown at 70% with his full number`, t2.includes(`Questionable this week: counted at 70% (${c1.fullProj.toFixed(1)} before)`), (t2.match(/Questionable this week:[^)]*\)/) || [""])[0]);
  await p.getByLabel("Find a player or team").fill(""); await p.click("[data-testid=dfs-pool-toggle]");
  await p.click("[data-testid=dfs-go]"); await p.waitForSelector("[data-testid=dfs-set]", { timeout: 300000 });
  const lus = await p.$$eval("[data-testid=dfs-lineup]", (els) => els.map((e) => e.textContent));
  check("a default build of five uses nobody the report lists Out or Doubtful", lus.length === 5 && outs.every((x) => lus.every((t) => !t.includes(x.name))), lus.length + " lineups");
  await p.click("[data-testid=dfs-qcut]"); const inj2 = await p.textContent("[data-testid=dfs-inj-line]");
  check("switching the discount off clears the result and stops listing anyone at 70%", (await p.$("[data-testid=dfs-set]")) === null && !/Counted at 70%: /.test(inj2));
  check("no sideways scroll at phone width", !(await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)));
  check("no page errors", errs.length === 0, errs.join(" | ")); await p.locator("[data-testid=dfs-inj-line]").scrollIntoViewIfNeeded(); await p.screenshot({ path: process.env.OUT + "/statuses_phone.png", fullPage: false });
  console.log(`${res.filter(Boolean).length} of ${res.length} checks passed`); await b.close(); process.exit(res.every(Boolean) ? 0 : 1);
})().catch((e) => { console.error("FAILED", e); process.exit(1); });
