// Build all by each contest's chip (queue entry build-all-risk, Dec 8 2026), in the browser on a phone-size screen:
// the missing-payout alert, the lead-back checkbox and its lineup, the cash rate on each card, and the regulars the
// missed-games rule left out on tonight's checklist. Positions, teams, the favourite and the missed-games numbers are
// read from the data files by this script, not taken from the page. It does not judge a lineup's quality
// (tests/dfs.test.js and research/multi_contest/risk_replay.js do that).
//   ROOT=<test root> DIR=<built page + the live data of Dec 7 (DAL @ SEA Showdown, a Classic slate)>
//   DIR2=<built page + the Week 12 test data with missed games> OUT=<folder for screenshots>
//   node research/experiments/browser_build_all_risk_check.js
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const ROOT = process.env.ROOT, DIR = process.env.DIR || "livenow", DIR2 = process.env.DIR2 || "dfs2", OUT = process.env.OUT || ".", TYPES = { ".html": "text/html", ".json": "application/json", ".js": "text/javascript" };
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
    return { cpt: b ? b.textContent : "", rest: line ? line.textContent.split(" with ")[1].split(", ") : [], small: l.textContent.replace(/\s+/g, " "), lead: !!l.querySelector("[data-testid=dfs-night-leadback-tag]"), leadText: (l.querySelector("[data-testid=dfs-night-leadback-tag]") || {}).textContent || "" }; }) })));
const pickSingles = async (p, n) => { await p.click("[data-testid=dfs-night-pick]"); await p.waitForSelector("[data-testid=dfs-night-list]");
  const labels = await p.$$eval("[data-testid=dfs-night-list] label", (ls) => ls.map((l) => l.textContent)), singles = labels.map((l, i) => [l, i]).filter(([l]) => /single entry/.test(l));
  const picks = n === 3 ? [singles[0], singles[Math.floor(singles.length / 2)], singles[singles.length - 1]] : singles.slice(0, n);
  for (const [, i] of picks) await p.locator("[data-testid=dfs-night-list] label").nth(i).click();
  await p.click("[data-testid=dfs-night-pick]"); await p.waitForTimeout(300); return picks.map(([l]) => l); };
// a payout typed in proportion to the contest (prizes and field from the lobby file): first place takes `share` of the prizes, the top `paid` of the field is paid
const payout = (dir, slateLabel, rowName, lobbyLabel, share, paid) => { const dk = data(dir, "dfs_dk.json"), sl = dk.slates.find((x) => x.label === slateLabel), field = +(lobbyLabel.match(/, ([\d,]+) entries/) || ["", "0"])[1].replace(/,/g, "");
  const c = dk.contests.find((x) => x.slate === sl.id && +x.field === field && x.name.includes(rowName)), first = Math.round(share * c.prizes), n = Math.max(3, Math.round(paid * field)), each = Math.max(1, Math.floor((c.prizes - first) / (n - 1)));
  return { text: `1: ${first}\n2-${n}: ${each}`, first, prizes: c.prizes, field }; };
const build = async (p, n) => { const t0 = Date.now(); await p.click("[data-testid=dfs-night-go]"); await p.waitForFunction((k) => document.querySelectorAll("[data-testid=dfs-night-card]").length === k || document.querySelector("[data-testid=dfs-night-error]"), n, { timeout: 600000 }); await p.waitForTimeout(400); return ((Date.now() - t0) / 1000).toFixed(1); };
const leadBox = "[data-testid=dfs-night-leadback]";

(async () => {
  const b = await chromium.launch();
  let { ctx, p, errs } = await open(b, DIR);

  // 1. Showdown, three single-entry contests, no payout read yet
  await pickSlate(p, "Showdown");
  check("with no contest loaded there is no payout alert and no lead-back box", !(await p.$("[data-testid=dfs-night-nopay]")) && !(await p.$(leadBox)));
  const lobby = await pickSingles(p, 3); const rowNames = await p.$$eval("[data-testid=dfs-night-row] h6", (hs) => hs.map((h) => h.textContent));
  let alert = await txt(p, "[data-testid=dfs-night-nopay]");
  check("three contests with no payout read: the alert names all three and says what the pick goes by", rowNames.length === 3 && rowNames.every((n) => alert.includes(n)) && /^No payout read for /.test(alert) && /Their lineups are picked from the field size alone/.test(alert), alert);
  check("the lead-back box is shown and ticked to start with (Showdown, two or more single-entry contests)", (await p.locator(leadBox).count()) === 1 && (await p.locator(`${leadBox} input`).isChecked()), one(await p.locator(leadBox).locator("xpath=ancestor::label").textContent()));
  const est = await txt(p, "[data-testid=dfs-night]");
  check("the note under the button says what each chip is picked for", /picked by its contest's chip: Safer for how often it cashes, Bold for a shot at the top 1%, Balanced for prize money back\./.test(est));

  // 2. typing a payout takes that contest off the alert
  const row0 = p.locator("[data-testid=dfs-night-row]").first(); await row0.getByRole("button", { name: "Type payout" }).click();
  const flat = payout(DIR, "DAL @ SEA", rowNames[0], lobby.find((l) => l.startsWith(rowNames[0])), 0.08, 0.25); await row0.locator("textarea:not([aria-hidden])").fill(flat.text); await p.waitForTimeout(300);
  alert = await txt(p, "[data-testid=dfs-night-nopay]"); const chip0 = one(await row0.locator("[data-testid=dfs-night-risk]").textContent());
  check("a typed payout takes its contest off the alert; the other two stay", !alert.includes(rowNames[0]) && alert.includes(rowNames[1]) && alert.includes(rowNames[2]) && /Their lineups are/.test(alert), alert.slice(0, 160));
  check("a flat payout (first place 8% of the prizes) makes its chip Safer", chip0 === "Safer", `${rowNames[0]}: first $${flat.first} of $${flat.prizes}, ${flat.field} entries: ${chip0}`);
  const row1 = p.locator("[data-testid=dfs-night-row]").nth(1); await row1.getByRole("button", { name: "Type payout" }).click();
  const steep = payout(DIR, "DAL @ SEA", rowNames[1], lobby.find((l) => l.startsWith(rowNames[1])), 0.3, 0.2); await row1.locator("textarea:not([aria-hidden])").fill(steep.text); await p.waitForTimeout(300);
  const chip1 = one(await row1.locator("[data-testid=dfs-night-risk]").textContent());
  check("a top-heavy payout (first place 30% of the prizes) makes its chip Bold", chip1 === "Bold", `${rowNames[1]}: first $${steep.first} of $${steep.prizes}, ${steep.field} entries: ${chip1}`);
  alert = await txt(p, "[data-testid=dfs-night-nopay]");
  check("with one contest left unread the alert names it alone, in the singular", alert.includes(rowNames[2]) && !alert.includes(rowNames[1]) && /Its lineup is picked from the field size alone/.test(alert), alert.slice(0, 160));
  const chips = await p.$$eval("[data-testid=dfs-night-risk]", (cs) => cs.map((c) => c.textContent));

  // 3. Build all: the lead-back lineup, the cash rate, different captains
  const P = slatePlayers(DIR, "DAL @ SEA"), g = data(DIR, "dfs.json").games.find((x) => x.away === "DAL" && x.home === "SEA"), fav = g.implied.SEA >= g.implied.DAL ? "SEA" : "DAL";
  let secs = await build(p, 3); let cs = await cards(p); let lus = cs.flatMap((c) => c.lineups);
  check("one build gives each contest a lineup with its own captain, no error", cs.length === 3 && lus.length === 3 && new Set(lus.map((l) => l.cpt)).size === 3 && !(await p.$("[data-testid=dfs-night-error]")), `${secs} s · chips ${chips.join(", ")} · captains: ${lus.map((l) => l.cpt).join(", ")}`);
  const lead = lus.filter((l) => l.lead), L = lead[0] || { cpt: "", rest: [] }, cp = P[L.cpt] || {}, mates = L.rest.map((n) => P[n] || {}).filter((x) => x.team === cp.team);
  check("exactly one lineup is marked as the favorite's lead back at captain", lead.length === 1, L.leadText);
  check("its captain is a running back on the favorite by the slate file and the game's implied points", cp.pos === "RB" && cp.team === fav && L.leadText.includes(`${fav} controls the game`), `${L.cpt}: ${cp.pos}, ${cp.team}; implied ${JSON.stringify(g.implied)}`);
  const hasK = Object.values(P).some((x) => x.team === fav && x.pos === "K");
  check("that lineup has the same team's defense and kicker", mates.some((x) => x.pos === "DST") && (!hasK || mates.some((x) => x.pos === "K")), L.rest.join(", "));
  const cashes = lus.map((l) => (l.small.match(/cashed in (\d+)%/) || [])[1]);
  check("every lineup's line gives how often it cashed in the test runs, beside its top-1% rate", cashes.every((c) => c !== undefined && +c >= 0 && +c <= 100) && lus.every((l) => /top 1% in [\d.]+% of test runs · cashed in \d+%/.test(l.small)), cashes.map((c) => c + "%").join(", "));
  const planAlerts = await p.$$eval("[data-testid=dfs-night-plan] .MuiAlert-root", (as) => as.map((a) => a.textContent));
  check("the missing-payout warning is shown once, above the button, not again inside the plan", !planAlerts.some((a) => /^No payout read for/.test(a)) && (await p.locator("[data-testid=dfs-night-nopay]").count()) === 1, planAlerts.join(" | ").slice(0, 200) || "no alert inside the plan");

  // 4. the checklist: a regular left out by the missed-games rule
  const proj = data(DIR, "dfs.json"), leftOut = Object.values(proj.players).filter((v) => v.miss && v.miss.n >= 2 && !v.inj && P[v.n] && v.miss.avg >= 8);
  const list = await p.$$eval("[data-testid=dfs-night-checklist] label", (ls) => ls.map((l) => l.textContent.replace(/\s+/g, " ")));
  const outRows = list.filter((r) => /left out: hasn't played since Week/.test(r));
  check("the checklist names each regular the missed-games rule left out (two or more missed games, not on the injury report, 8+ points a game)", leftOut.length >= 1 && outRows.length === leftOut.length && leftOut.every((v) => outRows.some((r) => r.startsWith(`${v.n} (${v.t})`) && r.includes(`since Week ${v.miss.last}`) && /if he's not on the inactive list, add him back/.test(r))), outRows.join(" | ") || `expected ${leftOut.map((v) => v.n).join(", ")}`);
  check("a left-out row does not say it is in any lineup; the other rows still do", outRows.every((r) => !/; in \d+ lineup/.test(r)) && list.filter((r) => !outRows.includes(r)).every((r) => /; in \d+ lineups?$/.test(r)), `${list.length} rows, ${outRows.length} left out`);
  check("no sideways scroll on a phone with the plan open", !(await sideScroll(p)));
  await p.locator("[data-testid=dfs-night]").screenshot({ path: `${OUT}/build_all_risk_phone.png` });

  // 5. the box unticked: no lead-back lineup
  await p.locator(`${leadBox} input`).click(); await p.waitForTimeout(300);
  check("unticking the box clears the plan and asks for a new build", !(await p.$("[data-testid=dfs-night-plan]")) && /Build all 3 lineups/.test(await txt(p, "[data-testid=dfs-night-go]")) && !(await p.locator(`${leadBox} input`).isChecked()));
  secs = await build(p, 3); cs = await cards(p); lus = cs.flatMap((c) => c.lineups);
  check("built with the box unticked: three lineups, three captains, none marked as the lead back", lus.length === 3 && new Set(lus.map((l) => l.cpt)).size === 3 && lus.every((l) => !l.lead), `${secs} s · captains: ${lus.map((l) => l.cpt).join(", ")}`);
  await p.locator(`${leadBox} input`).click(); await p.waitForTimeout(200);

  // 6. Bolder / Safer still work on a plan built by chip
  await build(p, 3); const before = (await cards(p))[0].text; await p.locator("[data-testid=dfs-night-card]").first().locator("[data-testid=dfs-night-bolder]").click(); await p.waitForTimeout(1500);
  const after = (await cards(p))[0].text, msg = one(await p.locator(".MuiSnackbarContent-message").last().textContent().catch(() => ""));
  check("Bolder on a card still answers: a different lineup or a plain message", after !== before || msg.length > 0, msg || "lineup changed");

  // 7. one contest: no box
  await p.locator("[data-testid=dfs-night-row]").nth(2).getByRole("button", { name: "Remove" }).click(); await p.waitForTimeout(200);
  check("with two contests the box stays", (await p.locator(leadBox).count()) === 1);
  await p.locator("[data-testid=dfs-night-row]").nth(1).getByRole("button", { name: "Remove" }).click(); await p.waitForTimeout(200);
  check("with one contest the box is gone, and a contest with its payout typed raises no alert", (await p.locator(leadBox).count()) === 0 && !(await p.$("[data-testid=dfs-night-nopay]")));
  secs = await build(p, 1); cs = await cards(p);
  check("one contest still builds, with no lead-back mark", cs.length === 1 && cs[0].lineups.length === 1 && !cs[0].lineups[0].lead && /cashed in \d+%/.test(cs[0].lineups[0].small), `${secs} s`);
  check("no page errors on the Showdown slate", errs.length === 0, errs.join(" | ")); await ctx.close();

  // 8. a Classic slate: by chip too, no lead-back box
  ({ ctx, p, errs } = await open(b, DIR)); await pickSlate(p, "Classic"); await pickSingles(p, 2);
  check("Classic: the payout alert is there and the lead-back box is not (it is for Showdown)", /^No payout read for /.test(await txt(p, "[data-testid=dfs-night-nopay]")) && (await p.locator(leadBox).count()) === 0);
  secs = await build(p, 2); cs = await cards(p); lus = cs.flatMap((c) => c.lineups);
  check("Classic: two lineups with different quarterbacks, each with its cash rate, none marked", lus.length === 2 && lus[0].cpt !== lus[1].cpt && lus.every((l) => /cashed in \d+%/.test(l.small) && !l.lead) && !(await p.$("[data-testid=dfs-night-error]")), `${secs} s · ${lus.map((l) => l.cpt).join(", ")}`);
  check("no page errors on the Classic slate", errs.length === 0, errs.join(" | ")); await ctx.close();

  // 8b. the Build step's "One lineup for each of my contests" is left as it was: no chip there, so no payout warnings
  ({ ctx, p, errs } = await open(b, DIR)); await pickSlate(p, "Showdown");
  await p.locator("[data-testid=dfs-mode]").locator("xpath=..").click(); await p.getByRole("option", { name: "One lineup for each of my contests" }).first().click(); await p.waitForTimeout(400);
  await p.click("[data-testid=dfs-go]"); await p.waitForSelector("[data-testid=dfs-set], [data-testid=dfs-error]", { timeout: 600000 }); await p.waitForTimeout(500);
  const stepText = await p.evaluate(() => document.querySelector("main").innerText), nStep = (await p.$$("[data-testid=dfs-lineup]")).length;
  check("Build step, one lineup for each contest: it builds as before, with no \"No payout read\" warning and no cash rate", nStep >= 2 && !(await p.$("[data-testid=dfs-error]")) && !/No payout read for/.test(stepText) && /One lineup for each of \d+ contests/.test(stepText), `${nStep} lineups`);
  check("no page errors on the Build step", errs.length === 0, errs.join(" | ")); await ctx.close();

  // 9. the Week 12 test data: the regular left out there
  // (this slate's lobby list has no single-entry contest: one multi-entry contest is picked and set to one lineup)
  ({ ctx, p, errs } = await open(b, DIR2)); await pickSlate(p, "Classic · Main"); await p.click("[data-testid=dfs-night-pick]"); await p.waitForSelector("[data-testid=dfs-night-list]");
  await p.locator("[data-testid=dfs-night-list] label", { hasText: "Flea Flicker" }).first().click(); await p.click("[data-testid=dfs-night-pick]"); await p.waitForTimeout(300);
  await p.locator("[data-testid=dfs-night-n]").first().locator("xpath=..").click(); await p.getByRole("option", { name: "1", exact: true }).click(); await p.waitForTimeout(400);
  const P2 = slatePlayers(DIR2, "Main"), proj2 = data(DIR2, "dfs.json"), out2 = Object.values(proj2.players).filter((v) => v.miss && v.miss.n >= 2 && !v.inj && P2[v.n] && v.miss.avg >= 8), low2 = Object.values(proj2.players).filter((v) => v.miss && v.miss.n >= 2 && !v.inj && P2[v.n] && v.miss.avg < 8);
  secs = await build(p, 1); const list2 = await p.$$eval("[data-testid=dfs-night-checklist] label", (ls) => ls.map((l) => l.textContent.replace(/\s+/g, " "))), outRows2 = list2.filter((r) => /left out: hasn't played since Week/.test(r));
  check("Week 12 data: the checklist names the left-out regulars from the projection file, and only those", out2.length >= 1 && outRows2.length === out2.length && out2.every((v) => outRows2.some((r) => r.startsWith(`${v.n} (${v.t})`) && r.includes(`since Week ${v.miss.last}`))), `${secs} s · ${outRows2.join(" | ")} · under 8 a game and not listed: ${low2.map((v) => v.n).join(", ") || "none in this data"}`);
  check("no page errors on the Week 12 data", errs.length === 0, errs.join(" | ")); await ctx.close();

  await b.close();
  console.log(`\n${res.filter(Boolean).length} of ${res.length} checks passed`); process.exit(res.every(Boolean) ? 0 : 1);
})().catch((e) => { console.log("FAIL the check script stopped: " + String(e && e.stack || e).slice(0, 900)); process.exit(1); });
