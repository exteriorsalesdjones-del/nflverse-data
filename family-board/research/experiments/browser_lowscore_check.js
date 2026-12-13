// The low-scoring lineup in Build all (queue entry low-score, Dec 11 2026), in the browser on a phone-size screen:
// the checkbox (Showdown, three or more single-entry contests, ticked to start with), the lineup it adds (a kicker or
// defense at captain with both defenses), the lead-back lineup beside it, and both boxes switched off one at a time.
// Positions and teams are read from the DraftKings slate file by this script, not taken from the page. It does not
// judge a lineup's quality (tests/dfs.test.js and research/multi_contest/low_replay.js do that).
//   ROOT=<test root> DIR=<built page + the live data of Dec 7 (DAL @ SEA Showdown, a Classic slate)>
//   OUT=<folder for screenshots> node research/experiments/browser_lowscore_check.js
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const ROOT = process.env.ROOT, DIR = process.env.DIR || "livenow", OUT = process.env.OUT || ".", TYPES = { ".html": "text/html", ".json": "application/json", ".js": "text/javascript" };
const serve = (ctx) => ctx.route("http://app.local/**", (route) => { const f = path.join(ROOT, decodeURIComponent(new URL(route.request().url()).pathname)); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, body: "" }); return route.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || "application/octet-stream", body: fs.readFileSync(f) }); });
const res = []; const check = (n, ok, d = "") => { res.push(!!ok); console.log((ok ? "PASS " : "FAIL ") + n + (d ? " — " + String(d).slice(0, 460) : "")); };
const one = (s) => (s || "").replace(/\s+/g, " ").trim();
const txt = async (p, sel) => one(await p.textContent(sel).catch(() => ""));
const sideScroll = (p) => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
const pickSlate = async (p, text) => { await p.evaluate(() => scrollTo(0, 0)); await p.click("[data-testid=dfs-slate] [role=combobox]"); await p.locator("[role=option]", { hasText: text }).first().click(); await p.waitForSelector("[data-testid=dfs-slate-summary]"); await p.waitForTimeout(1200); };
const open = async (b, dir) => { const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); await serve(ctx); const p = await ctx.newPage(); const errs = [];
  p.on("pageerror", (e) => errs.push(String(e))); p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|favicon/.test(m.text())) errs.push(m.text()); });
  await p.goto(`http://app.local/${dir}/index.html#dfs`); await p.waitForSelector("[data-testid=dfs-slate-summary]"); await p.waitForTimeout(1200); return { ctx, p, errs }; };
const data = (dir, f) => JSON.parse(fs.readFileSync(path.join(ROOT, dir, "data", f), "utf8"));
// the slate's players by name, straight from the DraftKings slate file
const slatePlayers = (dir, label) => { const s = data(dir, "dfs_dk.json").slates.find((x) => x.label === label), c = s.cols, by = {}; s.players.forEach((r) => { by[r[c.indexOf("name")]] = { pos: r[c.indexOf("pos")], team: r[c.indexOf("team")] }; }); return by; };
// what a plan card says: its contest, chip and lineups (captain, the other players, the small line, the tags)
const cards = (p) => p.$$eval("[data-testid=dfs-night-card]", (cs) => cs.map((c) => ({ text: c.textContent.replace(/\s+/g, " "),
  lineups: [...c.querySelectorAll("[data-testid=dfs-night-lineup]")].map((l) => { const line = [...l.querySelectorAll("p")].find((e) => / with /.test(e.textContent) && e.querySelector("b")), b = line && line.querySelector("b");
    return { cpt: b ? b.textContent : "", rest: line ? line.textContent.split(" with ")[1].split(", ") : [], small: l.textContent.replace(/\s+/g, " "), low: !!l.querySelector("[data-testid=dfs-night-lowscore-tag]"), lowText: (l.querySelector("[data-testid=dfs-night-lowscore-tag]") || {}).textContent || "", lead: !!l.querySelector("[data-testid=dfs-night-leadback-tag]"), leadText: (l.querySelector("[data-testid=dfs-night-leadback-tag]") || {}).textContent || "" }; }) })));
const pickSingles = async (p, n) => { await p.click("[data-testid=dfs-night-pick]"); await p.waitForSelector("[data-testid=dfs-night-list]");
  const labels = await p.$$eval("[data-testid=dfs-night-list] label", (ls) => ls.map((l) => l.textContent)), singles = labels.map((l, i) => [l, i]).filter(([l]) => /single entry/.test(l));
  const picks = n === 3 ? [singles[0], singles[Math.floor(singles.length / 2)], singles[singles.length - 1]] : singles.slice(0, n);
  for (const [, i] of picks) await p.locator("[data-testid=dfs-night-list] label").nth(i).click();
  await p.click("[data-testid=dfs-night-pick]"); await p.waitForTimeout(300); return picks.map(([l]) => l); };
const build = async (p, n) => { const t0 = Date.now(); await p.click("[data-testid=dfs-night-go]"); await p.waitForFunction((k) => document.querySelectorAll("[data-testid=dfs-night-card]").length === k || document.querySelector("[data-testid=dfs-night-error]"), n, { timeout: 600000 }); await p.waitForTimeout(400); return ((Date.now() - t0) / 1000).toFixed(1); };
const leadBox = "[data-testid=dfs-night-leadback]", lowBox = "[data-testid=dfs-night-lowscore]";
const ticked = (p, sel) => p.locator(`${sel} input`).isChecked();

(async () => {
  const b = await chromium.launch();
  let { ctx, p, errs } = await open(b, DIR);
  const P = slatePlayers(DIR, "DAL @ SEA"), dsts = Object.keys(P).filter((n) => P[n].pos === "DST");

  // 1. the box
  await pickSlate(p, "Showdown"); await pickSingles(p, 3);
  const label = one(await p.locator(lowBox).locator("xpath=ancestor::label").textContent().catch(() => ""));
  check("Showdown, three single-entry contests: the low-scoring box is shown and ticked, under the lead-back box", (await p.locator(lowBox).count()) === 1 && (await ticked(p, lowBox)) && (await p.locator(leadBox).count()) === 1 && (await ticked(p, leadBox)), label);
  check("its label says what the lineup is", label === "Always include one lineup for a close, low-scoring game: a kicker or defense at captain, with both defenses", label);

  // 2. Build all with both boxes ticked
  let secs = await build(p, 3), cs = await cards(p), lus = cs.flatMap((c) => c.lineups);
  check("one build gives three lineups with three captains, no error", lus.length === 3 && new Set(lus.map((l) => l.cpt)).size === 3 && !(await p.$("[data-testid=dfs-night-error]")), `${secs} s · captains: ${lus.map((l) => l.cpt).join(", ")}`);
  const low = lus.filter((l) => l.low), L = low[0] || { cpt: "", rest: [], lowText: "" }, cp = P[L.cpt] || {};
  check("exactly one lineup is marked as built for a close, low-scoring game", low.length === 1, L.lowText);
  check("its captain is a kicker or a defense by the slate file, and the mark names which", ["K", "DST"].includes(cp.pos) && L.lowText === `Built for a close, low-scoring game (a ${cp.pos === "DST" ? "defense" : "kicker"} at captain, both defenses)`, `${L.cpt}: ${cp.pos}, ${cp.team}`);
  check("it holds both defenses", dsts.length === 2 && dsts.every((d) => d === L.cpt || L.rest.includes(d)), `${L.cpt} captain with ${L.rest.join(", ")}`);
  const lead = lus.filter((l) => l.lead);
  check("the lead-back lineup is still there, on another contest", lead.length === 1 && !lead[0].low && (P[lead[0].cpt] || {}).pos === "RB", lead[0] ? `${lead[0].cpt} captain` : "none");
  check("every lineup is within the cap and gives its cash rate", lus.every((l) => { const m = l.small.match(/\$([\d,]+) (?:\(|·)/); return m && +m[1].replace(/,/g, "") <= 50000 && /cashed in \d+%/.test(l.small); }));
  const sheet = await txt(p, "[data-testid=dfs-night-list-text]");
  check("tonight's sheet lists all three lineups with their captains", lus.every((l) => sheet.includes(`${l.cpt} (CPT)`)), sheet.slice(0, 200));
  const planAlerts = await p.$$eval("[data-testid=dfs-night-plan] .MuiAlert-root", (as) => as.map((a) => a.textContent));
  check("neither forced lineup was dropped (no left-out warning)", !planAlerts.some((a) => /left out|could not be built/.test(a)), planAlerts.join(" | ").slice(0, 200) || "no alert inside the plan");
  check("no sideways scroll on a phone with the plan open", !(await sideScroll(p)));
  await p.locator("[data-testid=dfs-night]").screenshot({ path: `${OUT}/lowscore_phone.png` });

  // 3. the low-scoring box unticked
  await p.locator(`${lowBox} input`).click(); await p.waitForTimeout(300);
  check("unticking it clears the plan and asks for a new build", !(await p.$("[data-testid=dfs-night-plan]")) && !(await ticked(p, lowBox)) && /Build all 3 lineups/.test(await txt(p, "[data-testid=dfs-night-go]")));
  secs = await build(p, 3); lus = (await cards(p)).flatMap((c) => c.lineups);
  check("built without it: no low-scoring mark, the lead back stays, three captains", lus.length === 3 && lus.every((l) => !l.low) && lus.filter((l) => l.lead).length === 1 && new Set(lus.map((l) => l.cpt)).size === 3, `${secs} s · captains: ${lus.map((l) => l.cpt).join(", ")}`);

  // 4. low-scoring on, lead back off
  await p.locator(`${lowBox} input`).click(); await p.locator(`${leadBox} input`).click(); await p.waitForTimeout(300);
  secs = await build(p, 3); lus = (await cards(p)).flatMap((c) => c.lineups);
  check("low-scoring ticked, lead back unticked: one low-scoring lineup, no lead-back mark", lus.length === 3 && lus.filter((l) => l.low).length === 1 && lus.every((l) => !l.lead) && new Set(lus.map((l) => l.cpt)).size === 3, `${secs} s · captains: ${lus.map((l) => l.cpt).join(", ")}`);
  await p.locator(`${leadBox} input`).click(); await p.waitForTimeout(200);

  // 5. two contests: the box goes, the lead-back box stays
  await p.locator("[data-testid=dfs-night-row]").nth(2).getByRole("button", { name: "Remove" }).click(); await p.waitForTimeout(300);
  check("with two contests the low-scoring box is gone and the lead-back box stays", (await p.locator(lowBox).count()) === 0 && (await p.locator(leadBox).count()) === 1);
  secs = await build(p, 2); lus = (await cards(p)).flatMap((c) => c.lineups);
  check("two contests build with no low-scoring lineup", lus.length === 2 && lus.every((l) => !l.low) && !(await p.$("[data-testid=dfs-night-error]")), `${secs} s · captains: ${lus.map((l) => l.cpt).join(", ")}`);
  const tiny = await p.$$eval("[data-testid=dfs-night] button, [data-testid=dfs-night] [role=combobox], [data-testid=dfs-night] label", (els) => els.map((e) => { const r = e.getBoundingClientRect(); return [e.textContent.trim().slice(0, 24), Math.round(r.height)]; }).filter((x) => x[1] > 0 && x[1] < 24));
  check("no control in the section is under 24 px tall", tiny.length === 0, JSON.stringify(tiny.slice(0, 3)));
  check("no page errors on the Showdown slate", errs.length === 0, errs.join(" | ")); await ctx.close();

  // 6. a Classic slate: neither box
  ({ ctx, p, errs } = await open(b, DIR)); await pickSlate(p, "Classic"); await p.click("[data-testid=dfs-night-pick]"); await p.waitForSelector("[data-testid=dfs-night-list]");
  const labels = await p.$$eval("[data-testid=dfs-night-list] label", (ls) => ls.map((l) => l.textContent)), singles = labels.map((l, i) => [l, i]).filter(([l]) => /single entry/.test(l)).slice(0, 3);
  for (const [, i] of singles) await p.locator("[data-testid=dfs-night-list] label").nth(i).click(); await p.click("[data-testid=dfs-night-pick]"); await p.waitForTimeout(300);
  check("Classic, three single-entry contests: neither box is offered (both are for Showdown)", singles.length === 3 && (await p.locator(lowBox).count()) === 0 && (await p.locator(leadBox).count()) === 0, `${singles.length} single-entry contests picked`);
  secs = await build(p, 3); lus = (await cards(p)).flatMap((c) => c.lineups);
  check("Classic: three lineups, none marked", lus.length === 3 && lus.every((l) => !l.low && !l.lead) && !(await p.$("[data-testid=dfs-night-error]")), `${secs} s`);
  check("no page errors on the Classic slate", errs.length === 0, errs.join(" | ")); await ctx.close();

  await b.close();
  console.log(`\n${res.filter(Boolean).length} of ${res.length} checks passed`); process.exit(res.every(Boolean) ? 0 : 1);
})().catch((e) => { console.log("FAIL the check script stopped: " + String(e && e.stack || e).slice(0, 900)); process.exit(1); });
