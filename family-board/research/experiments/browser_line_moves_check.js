// Queue entry "line-moves" (Dec 7 2026): game line moves in the four-page DFS layout, in the browser.
// Part 1 uses the live data of Dec 7 as it is (the odds feed there is older than the projections: nothing may be
// applied by itself). Part 2 serves the same data with one change made on the way: the DraftKings line of the
// Showdown's game in data/odds_feed.json gets another total and a capture time after the projections were made, so
// the feed path runs on the real file shapes. It checks what the page does, not whether the adjustment is right
// (research/line_moves/line_moves.py and tests/line_moves.test.js are for that).
//   ROOT=<test root> DIR=<built page + the live data of Dec 7> OUT=<folder for screenshots>
//   node research/experiments/browser_line_moves_check.js
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const ROOT = process.env.ROOT, DIR = process.env.DIR || "livenow", OUT = process.env.OUT || ".", TYPES = { ".html": "text/html", ".json": "application/json", ".js": "text/javascript" };
const FEED_TOTAL = 49.5;   // part 2: the feed's new total for the game
const serve = (ctx, feedEdit) => ctx.route("http://app.local/**", (route) => { const f = path.join(ROOT, decodeURIComponent(new URL(route.request().url()).pathname)); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, body: "" });
  let body = fs.readFileSync(f); if (feedEdit && path.basename(f) === "odds_feed.json") body = Buffer.from(JSON.stringify(feedEdit(JSON.parse(body.toString("utf8")))));
  return route.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || "application/octet-stream", body }); });
const res = []; const check = (n, ok, d = "") => { res.push(!!ok); console.log((ok ? "PASS " : "FAIL ") + n + (d ? " — " + String(d).slice(0, 380) : "")); };
const one = (s) => (s || "").replace(/\s+/g, " ").trim();
const txt = async (p, sel) => one(await p.textContent(sel).catch(() => ""));
const sub = async (p, name) => { await p.click(`nav[aria-label='DFS pages'] a:has-text('${name}')`); await p.waitForTimeout(400); };
const pickSlate = async (p, text) => { await p.evaluate(() => scrollTo(0, 0)); await p.click("[data-testid=dfs-slate] [role=combobox]"); await p.locator("[role=option]", { hasText: text }).first().click(); await p.waitForSelector("[data-testid=dfs-slate-summary]"); await p.waitForTimeout(1500); };
const head = (p) => p.evaluate(() => { const e = document.querySelector("[data-testid=dfs-line-moves]"); return e ? e.innerText.split("\n")[0] : ""; });
const openLines = async (p) => { const b = p.locator("[data-testid=dfs-line-moves]").getByRole("button", { name: /^(Lines|Hide)$/ }); if ((await b.getAttribute("aria-expanded")) !== "true") { await b.click(); await p.waitForTimeout(400); } };
const adjusted = async (p) => (one(await p.locator("[data-testid=dfs-line-moves]").innerText()).match(/Adjusted: [^.]*(\.\d[^.]*)*\./) || [""])[0];
const open = async (b, feedEdit) => { const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); await serve(ctx, feedEdit); const p = await ctx.newPage(); const errs = [];
  p.on("pageerror", (e) => errs.push(String(e))); p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|favicon/.test(m.text())) errs.push(m.text()); });
  await p.goto(`http://app.local/${DIR}/index.html#dfs`); await p.waitForSelector("[data-testid=dfs-slate-summary]"); await p.waitForTimeout(1200); await pickSlate(p, "Showdown"); return { ctx, p, errs }; };
// one player's projection as the Players page shows it (the first number after his name in his row or card)
const flagsOf = async (p, name) => one(await p.locator("[data-testid=dfs-pool-list] >> text=" + name).first().locator("xpath=ancestor::*[self::tr or self::div][1]/..").first().innerText().catch(() => ""));

(async () => {
  const proj = JSON.parse(fs.readFileSync(path.join(ROOT, DIR, "data/dfs.json"), "utf8")), feed0 = JSON.parse(fs.readFileSync(path.join(ROOT, DIR, "data/odds_feed.json"), "utf8"));
  const b = await chromium.launch();
  let { ctx, p, errs } = await open(b);
  const slateText = await txt(p, "[data-testid=dfs-slate] [role=combobox]"), teams = (slateText.match(/([A-Z]{2,3}) @ ([A-Z]{2,3})/) || []).slice(1);
  const g = (proj.games || []).find((x) => x.away === teams[0] && x.home === teams[1]);
  if (!g) { console.log("FAILED: the Showdown slate's game is not in data/dfs.json", slateText); process.exit(1); }
  const gid = g.g, baseText = `total ${g.total}, ${g.spread > 0 ? g.home : g.away} by ${Math.abs(g.spread)}`, older = Date.parse(feed0.pulled_at) < Date.parse(proj.generated_at);
  console.log(`game ${gid}: projections used ${baseText}; feed pulled ${feed0.pulled_at}, projections made ${proj.generated_at}`);

  // ---- Part 1: the live data as it is
  const order = await p.$$eval("[data-testid=dfs-slate] [data-testid$='-line'], [data-testid=dfs-slate] [data-testid=dfs-line-moves]", (els) => els.map((e) => e.getAttribute("data-testid")));
  const iLM = order.indexOf("dfs-line-moves");
  check("Slate step: Game lines is one of the adjustment lines, after injuries and weather, before prop lines and missed games", iLM >= 0 && order.indexOf("dfs-inj-line") < iLM && (order.indexOf("dfs-wind-line") < 0 || order.indexOf("dfs-wind-line") < iLM) && (order.indexOf("dfs-props-line") < 0 || order.indexOf("dfs-props-line") > iLM) && (order.indexOf("dfs-back-line") < 0 || order.indexOf("dfs-back-line") > iLM), order.join(", "));
  const h0 = await head(p);
  check("a feed older than the projections is not applied: the line says no line has moved, and there is no switch", !older || (/^Game lines: no line has moved since the projections/.test(h0) && (await p.$("[data-testid=dfs-line-on]")) === null), `${h0}${older ? "" : " (this data's feed is newer than its projections: not checked)"}`);
  const foldedH = await p.evaluate(() => Math.round(document.querySelector("[data-testid=dfs-line-moves]").getBoundingClientRect().height));
  check("folded, it is one line", foldedH <= 64 && (await p.$(`[data-testid="dfs-line-total-${gid}"]`).then((e) => !e || e.isVisible().then((v) => !v))), `${foldedH}px tall`);
  await openLines(p);
  const box0 = one(await p.locator("[data-testid=dfs-line-moves]").innerText());
  check("opened, it shows the line the projections used for this slate's game and two fields to type in", new RegExp(`${g.away} at ${g.home}: projections used ${baseText.replace(/\./g, "\\.")}\\.`).test(box0) && (await p.locator("[data-testid=dfs-line-game]").count()) === 1 && (await p.locator(`[data-testid="dfs-line-total-${gid}"]`).isVisible()) && (await p.locator(`[data-testid="dfs-line-spread-${gid}"]`).isVisible()), box0.slice(0, 170));
  check("it says how the spread is typed and that the numbers are estimates", /Spread as the sportsbooks show it: -7 means the home team is favored by 7\./.test(box0) && (await p.locator("[data-testid=dfs-line-moves]").getByText("How much a line moves players").count()) === 1);
  await sub(p, "Players"); const before = await p.evaluate(() => document.querySelector("[data-testid=dfs-pool-list]").innerText); await sub(p, "Build"); await openLines(p);

  // typing a total 4 points lower
  await p.fill(`[data-testid="dfs-line-total-${gid}"]`, String(g.total - 4)); await p.waitForTimeout(600);
  const h1 = await head(p), adj1 = await adjusted(p), nAdj = +(h1.match(/(\d+) players adjusted/) || [0, 0])[1];
  check("typing a total 4 points lower adjusts that game's players and the line says how many, and that it is yours", nAdj >= 10 && /\(1 typed by you\)/.test(h1), h1);
  const qb = (adj1.match(/-6\.3%/g) || []).length;
  check("the biggest changes are listed with their size; a quarterback moves 4 x 1.57% = -6.3%", /^Adjusted: /.test(adj1) && qb >= 1, adj1);
  await p.locator("[data-testid=dfs-line-moves]").screenshot({ path: `${OUT}/line_moves_phone.png` });
  await sub(p, "Players"); const listText = await p.evaluate(() => document.querySelector("[data-testid=dfs-pool-list]").innerText);
  const flag = `Line moved (${baseText} to total ${g.total - 4}, ${g.spread > 0 ? g.home : g.away} by ${Math.abs(g.spread)}, yours): counted at`;
  check("Players page: adjusted players carry a flag with the old line, the new one, that it is yours, and the number before", listText.includes(flag) && /counted at 9\d% \([\d.]+ before\)/.test(listText) && listText !== before, (listText.match(/Line moved[^\n]*/) || [""])[0]);
  await sub(p, "Build"); await openLines(p);
  check("the typed line is still there after a visit to another DFS page", (await p.inputValue(`[data-testid="dfs-line-total-${gid}"]`)) === String(g.total - 4) && (await head(p)) === h1);

  // the home team favored by 3 more
  const homeLine = -(g.spread + 3); await p.fill(`[data-testid="dfs-line-spread-${gid}"]`, String(homeLine)); await p.waitForTimeout(600);
  const adj2 = await adjusted(p);
  check("adding a spread (home favored by 3 more) moves the home defense up the most: 4 x 1.77% + 3 x 2.57% = +14.8%", /\+14\.8%/.test(adj2), adj2);

  // build with the adjustment on
  const t0 = Date.now(); await p.evaluate(() => { const e = document.querySelector("[data-testid=dfs-go]"); e && e.scrollIntoView({ block: "center" }); }); await p.click("[data-testid=dfs-go]"); await p.waitForSelector("[data-testid=dfs-set], [data-testid=dfs-error]", { timeout: 600000 });
  check("a build with typed lines gives lineups", (await p.$$("[data-testid=dfs-lineup]")).length >= 1 && !(await p.$("[data-testid=dfs-error]")), `${(await p.$$("[data-testid=dfs-lineup]")).length} lineups in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  await p.evaluate(() => scrollTo(0, 0)); await openLines(p); await p.fill(`[data-testid="dfs-line-total-${gid}"]`, "50"); await p.waitForTimeout(600);
  check("changing a line after a build clears the built lineups (they were made from other numbers)", (await p.$$("[data-testid=dfs-lineup]")).length === 0);

  // widths, names, sizes
  const wide = []; for (const w of [320, 390, 820, 1440, 390]) { await p.setViewportSize({ width: w, height: 844 }); await p.waitForTimeout(300); if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) wide.push(w); }
  check("no sideways scroll at 320, 390, 820 or 1440 px with the lines open", wide.length === 0, wide.join(", "));
  await openLines(p);
  const ctl = await p.$$eval("[data-testid=dfs-line-moves] button, [data-testid=dfs-line-moves] input", (els) => els.map((e) => { const r = e.getBoundingClientRect(), box = e.tagName === "INPUT" && e.type !== "checkbox" ? e.closest(".MuiInputBase-root").getBoundingClientRect() : r, lb = e.getAttribute("aria-labelledby"); return { h: Math.round(box.height), name: (e.getAttribute("aria-label") || (lb && (document.getElementById(lb) || {}).textContent) || (e.id && (document.querySelector(`label[for="${e.id}"]`) || {}).textContent) || e.textContent || "").trim() }; }).filter((x) => x.h > 0));
  check("every control in the line has a name and is at least 24 px tall", ctl.length >= 4 && ctl.every((c) => c.name && c.h >= 24), JSON.stringify(ctl));

  // clearing puts everything back
  await p.fill(`[data-testid="dfs-line-total-${gid}"]`, ""); await p.fill(`[data-testid="dfs-line-spread-${gid}"]`, ""); await p.waitForTimeout(600);
  await sub(p, "Players"); const after = await p.evaluate(() => document.querySelector("[data-testid=dfs-pool-list]").innerText); await sub(p, "Build");
  check("clearing both fields puts every projection back", after === before && /no line has moved since the projections/.test(await head(p)), await head(p));
  // a reload forgets typed lines (they are not saved anywhere)
  await openLines(p); await p.fill(`[data-testid="dfs-line-total-${gid}"]`, "40"); await p.waitForTimeout(400); await p.reload(); await p.waitForSelector("[data-testid=dfs-slate-summary]"); await p.waitForTimeout(1200); await pickSlate(p, "Showdown");
  check("typed lines are not remembered after a reload", /no line has moved since the projections/.test(await head(p)), await head(p));
  check("no page errors (live data)", errs.length === 0, errs.join(" | ")); await ctx.close();

  // ---- Part 2: the same data, with the feed's DraftKings line for this game changed and captured after the projections
  const later = new Date(Date.parse(proj.generated_at) + 3 * 3600e3).toISOString();
  const feedEdit = (f) => { f.pulled_at = later; (f.game_lines || []).forEach((m) => { if (m.game_id === gid && m.book === "DraftKings") { m.total = { ...m.total, line: FEED_TOTAL }; m.captured_at = later; m.changed_at = later; } }); return f; };
  ({ ctx, p, errs } = await open(b, feedEdit));
  const hf = await head(p), nFeed = +(hf.match(/(\d+) players adjusted/) || [0, 0])[1];
  check("a DraftKings line captured after the projections is applied by itself, with its switch on", nFeed >= 10 && !/typed by you/.test(hf) && (await p.locator("[data-testid=dfs-line-on]").isChecked()), hf);
  await openLines(p); const boxF = one(await p.locator("[data-testid=dfs-line-moves]").innerText());
  check("opened, it names the book, the time and the newer line beside the one the projections used", new RegExp(`Newer from DraftKings \\([^)]* ET\\): total ${String(FEED_TOTAL).replace(".", "\\.")}, `).test(boxF) && /The switch: use newer lines from the odds feed \(1 game\)\./.test(boxF), (boxF.match(/Newer from[^.]*\.\d?[^.]*\./) || [""])[0]);
  await sub(p, "Players"); const lf = await p.evaluate(() => document.querySelector("[data-testid=dfs-pool-list]").innerText); await sub(p, "Build");
  check("the players' flag gives the feed's line and does not say it is yours", lf.includes(`Line moved (${baseText} to total ${FEED_TOTAL}, `) && !/, yours\): counted/.test(lf), (lf.match(/Line moved[^\n]*/) || [""])[0]);
  await p.locator("[data-testid=dfs-line-on]").click(); await p.waitForTimeout(600);
  const hOff = await head(p); await sub(p, "Players"); const lOff = await p.evaluate(() => document.querySelector("[data-testid=dfs-pool-list]").innerText); await sub(p, "Build");
  check("switching it off puts the projections back and the line says the newer lines are not applied", /newer lines in the feed, not applied/.test(hOff) && lOff === before, hOff);
  await openLines(p); await p.fill(`[data-testid="dfs-line-total-${gid}"]`, String(g.total + 2)); await p.waitForTimeout(600);
  await sub(p, "Players"); const lMine = await p.evaluate(() => document.querySelector("[data-testid=dfs-pool-list]").innerText); await sub(p, "Build");
  check("a typed line is applied even with the feed switch off", lMine.includes(`to total ${g.total + 2}, `) && /, yours\): counted/.test(lMine), (lMine.match(/Line moved[^\n]*/) || [""])[0]);
  await p.locator("[data-testid=dfs-line-on]").click(); await p.waitForTimeout(600);
  await sub(p, "Players"); const lBoth = await p.evaluate(() => document.querySelector("[data-testid=dfs-pool-list]").innerText); await sub(p, "Build");
  check("with both, the typed line wins over the feed's", lBoth.includes(`to total ${g.total + 2}, `) && !lBoth.includes(`to total ${FEED_TOTAL}, `));
  check("no page errors (newer feed line)", errs.length === 0, errs.join(" | ")); await ctx.close();

  const ok = res.filter(Boolean).length; console.log(`${ok} of ${res.length} checks passed`); await b.close(); process.exit(ok === res.length ? 0 : 1);
})().catch((e) => { console.error("FAILED", e); process.exit(1); });
