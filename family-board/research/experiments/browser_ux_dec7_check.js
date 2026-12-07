// DFS layout pass (Mon Dec 7 2026): browser check of the new DFS sub-pages, folds, remembered settings, the slate picked
// on opening, "Players to know", the Build bar, the wide-screen layout, dark mode, widths from 320 to 1440 px, and basic
// accessibility (names on controls, tap sizes, text contrast). It checks layout and behavior only: no projection,
// lineup or result is judged here (the older checks do that, run through dfs_subpages.js).
//   ROOT=<test root> DIR=<folder with the built page and its data> OUT=<folder for screenshots> node research/experiments/browser_ux_dec7_check.js
// Run on Dec 7 with DIR=ux1: the Dec 7 build over the live data of Sunday Dec 6 (Week 13 projections, imported slates).
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const ROOT = process.env.ROOT, DIR = process.env.DIR || "ux1", OUT = process.env.OUT || ".", TYPES = { ".html": "text/html", ".json": "application/json", ".js": "text/javascript", ".css": "text/css", ".png": "image/png" };
const serve = (ctx) => ctx.route("http://app.local/**", (route) => { const f = path.join(ROOT, decodeURIComponent(new URL(route.request().url()).pathname)); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, body: "" }); return route.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || "application/octet-stream", body: fs.readFileSync(f) }); });
const res = []; const check = (n, ok, d = "") => { res.push(!!ok); console.log((ok ? "PASS " : "FAIL ") + n + (d ? " — " + String(d).slice(0, 400) : "")); };
const URL0 = `http://app.local/${DIR}/index.html`;
const FB = require(path.join(__dirname, "../../artifact/lib.js"));
// The slate the page should open with on a first visit, worked out here from the import by the written rule (not
// with the page's code): the next Main classic slate, else the upcoming classic slate with the most games, else the
// Main classic slate, else the latest classic slate.
function expectedSlate() {
  const dk = JSON.parse(fs.readFileSync(path.join(ROOT, DIR, "data/dfs_dk.json"), "utf8")), now = Date.now(), start = (x) => FB.etToUtcMs(x.start_et) || 0;
  const classic = dk.slates.filter((x) => x.format !== "showdown"), up = classic.filter((x) => start(x) > now), main = (a) => a.find((x) => /^main$/i.test(x.label));
  return main(up) || up.slice().sort((a, b) => b.games - a.games)[0] || main(classic) || classic.slice().sort((a, b) => start(b) - start(a) || b.games - a.games)[0] || dk.slates[0];
}
const PAGES = [["dfs", "Build"], ["dfs-players", "Players"], ["dfs-mine", "My lineups"], ["dfs-results", "Results"]];
const sub = async (p, name) => { await p.click(`nav[aria-label='DFS pages'] a:has-text('${name}')`); await p.waitForTimeout(300); };
const visible = (p, sel) => p.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== "hidden"; }, sel);
const sideScroll = (p) => p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
const newCtx = async (b, o = {}) => { const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, ...o }); await serve(ctx); return ctx; };
const errsOf = (p, errs) => { p.on("pageerror", (e) => errs.push(String(e))); p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|favicon/.test(m.text())) errs.push(m.text()); }); return p; };

// Controls with no name a screen reader could read, and buttons smaller than 24 px (the WCAG 2.2 minimum target).
const a11y = (p) => p.evaluate(() => {
  const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== "hidden"; };
  const nameOf = (e) => { const l = e.getAttribute("aria-label"); if (l && l.trim()) return l; const lb = e.getAttribute("aria-labelledby"); if (lb) { const t = lb.split(" ").map((i) => (document.getElementById(i) || {}).textContent || "").join(" ").trim(); if (t) return t; }
    if (e.id) { const f = document.querySelector(`label[for="${e.id}"]`); if (f && f.textContent.trim()) return f.textContent; } const c = e.closest("label"); if (c && c.textContent.trim()) return c.textContent;
    if (e.tagName !== "INPUT" && e.textContent.trim()) return e.textContent; return e.getAttribute("title") || ""; };
  const main = document.querySelector("main"); const els = [...main.querySelectorAll("button, [role=button], [role=combobox], input:not([type=hidden]), a[href], textarea")].filter((e) => vis(e) || (e.tagName === "INPUT" && vis(e.parentElement)));
  const noName = els.filter((e) => !nameOf(e).trim() && !(e.getAttribute("aria-hidden") === "true") && !(e.tagName === "INPUT" && e.getAttribute("aria-hidden") === "true") && !e.classList.contains("MuiSelect-nativeInput"));
  const btn = els.filter((e) => e.tagName === "BUTTON" || e.getAttribute("role") === "button" || e.tagName === "A");
  const small = btn.filter((e) => { const r = e.getBoundingClientRect(); return r.height < 24 || r.width < 24; });
  const under44 = btn.filter((e) => e.getBoundingClientRect().height < 44).length;
  return { controls: els.length, noName: noName.map((e) => e.outerHTML.slice(0, 120)), small: small.map((e) => (e.textContent || e.getAttribute("aria-label") || "").slice(0, 40) + " " + Math.round(e.getBoundingClientRect().height)), buttons: btn.length, under44 };
});

// Text contrast of a sample of text on the page against the first solid background behind it.
const contrast = (p) => p.evaluate(() => {
  const rgb = (s) => { const m = s.match(/rgba?\(([^)]+)\)/); if (!m) return null; const v = m[1].split(",").map((x) => parseFloat(x)); return { r: v[0], g: v[1], b: v[2], a: v.length > 3 ? v[3] : 1 }; };
  const lum = (c) => { const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const bgOf = (e) => { const layers = []; let n = e; while (n) { const c = rgb(getComputedStyle(n).backgroundColor); if (c && c.a > 0) { layers.push(c); if (c.a >= 1) break; } n = n.parentElement; }
    let base = { r: 255, g: 255, b: 255 }; for (let i = layers.length - 1; i >= 0; i--) { const c = layers[i]; base = { r: c.r * c.a + base.r * (1 - c.a), g: c.g * c.a + base.g * (1 - c.a), b: c.b * c.a + base.b * (1 - c.a) }; } return base; };
  const worst = []; let n = 0;
  [...document.querySelectorAll("main p, main span, main h2, main h3, main h6, main button, main a, main td, main th, main label")].forEach((e) => {
    if (!e.childNodes.length || ![...e.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim())) return; const r = e.getBoundingClientRect(); if (!r.width || !r.height) return;
    const cs = getComputedStyle(e); if (cs.visibility === "hidden" || e.closest("[aria-disabled=true], .Mui-disabled, [disabled]")) return;
    const fg = rgb(cs.color); if (!fg) return; const bg = bgOf(e); const f = { r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a) };
    const L1 = lum(f), L2 = lum(bg), ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05); const large = parseFloat(cs.fontSize) >= 24 || (parseFloat(cs.fontSize) >= 18.66 && +cs.fontWeight >= 700); n++;
    if (ratio < (large ? 3 : 4.5)) worst.push(`${e.textContent.trim().slice(0, 30)} ${ratio.toFixed(2)}`); });
  return { n, worst: worst.slice(0, 8), fails: worst.length, bodyBg: getComputedStyle(document.body).backgroundColor };
});

(async () => {
  const b = await chromium.launch(); const errs = [];
  // ---- Phone, first visit: nothing remembered yet
  let ctx = await newCtx(b); let p = errsOf(await ctx.newPage(), errs);
  await p.goto(URL0 + "#home"); await p.waitForSelector("#main-nav button");
  let t = Date.now(); await p.click("#main-nav button:has-text('DFS')"); await p.waitForSelector("[data-testid=dfs-slate-summary]", { timeout: 20000 }).catch(() => {}); const readyMs = Date.now() - t;
  const picked = await p.textContent("[data-testid=dfs-slate] [role=combobox]").catch(() => "");
  const want = expectedSlate(), wantText = `${want.format === "showdown" ? "Showdown" : "Classic"} · ${want.label} · ${want.games} game`;
  check("first visit: a slate is picked with no tap (the next Main slate, else the next classic slate)", picked.startsWith(wantText) && (await visible(p, "[data-testid=dfs-slate-summary]")), `${picked} · expected ${wantText}… · ready in ${readyMs} ms`);
  const tabs = await p.$$eval("nav[aria-label='DFS pages'] a", (a) => a.map((x) => [x.textContent, x.getAttribute("aria-current")]));
  check("DFS sub-pages: Build, Players, My lineups, Results, with Build marked as the current page", tabs.map((x) => x[0]).join("|") === "Build|Players|My lineups|Results" && tabs[0][1] === "page" && tabs.slice(1).every((x) => !x[1]), JSON.stringify(tabs));
  const intro = await p.textContent("[data-testid=dfs-intro]");
  check("the honest note stays at the top: up to 20 lineups, estimates tested on past seasons, not on real contests, no promise", /Up to 20 /.test(intro) && /not on real contests/.test(intro) && /nothing here is a promise of winning or cashing/.test(intro), intro);
  const order = await p.$$eval("main section[data-testid]", (s) => s.map((x) => x.getAttribute("data-testid")));
  // "Your contests tonight" (added Dec 7, after this layout) sits between the slate and the contest when the slate has DraftKings contests
  check("Build page order: slate, (your contests tonight), contest, players to know, build", order.filter((x) => x !== "dfs-night").join(",") === "dfs-slate,dfs-contest,dfs-spot,dfs-build" && (!order.includes("dfs-night") || order.indexOf("dfs-night") === 1), order.join(","));
  check("no lineups, player list, saved lineups or past results on the Build page before a build", !(await p.$("[data-testid=dfs-results]")) && !(await p.$("[data-testid=dfs-pool-list]")) && !(await p.$("[data-testid=dfs-learn]")) && !(await p.$("[data-testid=dfs-mine]")));

  // "Why" folds: closed, text already in the page, one tap opens
  const whys = await p.$$eval("main button[aria-expanded]", (bs) => bs.filter((x) => /Why|How|What|Games and kickoffs|About|Details|Who/.test(x.textContent)).map((x) => [x.textContent, x.getAttribute("aria-expanded")]));
  check("research notes are folded behind links (all closed at first)", whys.length >= 5 && whys.every((x) => x[1] === "false"), whys.length + " folds: " + whys.map((x) => x[0]).slice(0, 8).join(", "));
  const g = "[data-testid=dfs-slate-games]";
  const gText = await p.textContent(g); const gVis0 = await visible(p, g); await p.click("[data-testid=dfs-slate-games-why]"); await p.waitForTimeout(450);
  check("a fold keeps its text in the page and shows it on one tap", gText.length > 20 && !gVis0 && (await visible(p, g)) && (await p.getAttribute("[data-testid=dfs-slate-games-why]", "aria-expanded")) === "true", gText.slice(0, 80));

  // Contest: two fields up front, the rest folded
  check("contest: type and field size up front, fee and payouts folded", (await visible(p, "[data-testid=dfs-contest-quick]")) && !!(await p.$("[data-testid=dfs-kind]")) && !(await visible(p, "[data-testid=dfs-fee]")));
  await p.click("[data-testid=dfs-contest-edit]"); await p.waitForTimeout(450);
  const n0 = +(await p.inputValue("[data-testid=dfs-n]")); await p.fill("[data-testid=dfs-fee]", "3"); await p.waitForTimeout(200);
  const cost = await p.textContent("[data-testid=dfs-cost]");
  check("fee and payouts open on a tap and the cost line follows the fee", (await visible(p, "[data-testid=dfs-fee]")) && cost.includes("$" + 3 * n0), cost);
  await p.fill("[data-testid=dfs-fee]", "0"); await p.click("[data-testid=dfs-contest-edit]"); await p.waitForTimeout(300);
  const hasFind = !!(await p.$("[data-testid=dfs-contest-find]"));
  if (hasFind) { await p.click("[data-testid=dfs-contest-find]"); await p.waitForTimeout(450); check("the DraftKings contest finder opens on a tap", (await visible(p, "[data-testid=dfs-finder]")) && (await p.$$("[data-testid=dfs-contest-row]")).length > 0, (await p.$$("[data-testid=dfs-contest-row]")).length + " contests listed"); await p.click("[data-testid=dfs-contest-find]"); await p.waitForTimeout(300); }

  // More settings
  const more = await p.textContent("[data-testid=dfs-more]");
  check("rarely changed switches sit under More settings, closed while nothing is changed", /More settings/.test(more) && !/changed/.test(more) && (await p.getAttribute("[data-testid=dfs-more]", "aria-expanded")) === "false" && !(await visible(p, "[data-testid=dfs-player-pool]")), more);
  await p.click("[data-testid=dfs-more]"); await p.waitForTimeout(450); check("More settings opens on a tap", await visible(p, "[data-testid=dfs-player-pool]")); await p.click("[data-testid=dfs-more]"); await p.waitForTimeout(300);

  // Players to know
  const lists = [];
  for (const k of ["top", "value", "ceil", "cheap", "games", "hidden"]) { await p.click(`[data-testid=dfs-spot-${k}]`); await p.waitForTimeout(250);
    lists.push([k, (await p.$$("[data-testid=dfs-spot-list] button[aria-label^='Lock']")).length, ((await p.textContent("[data-testid=dfs-spotlight]")) || "").length]); }
  check("Players to know: every list opens; the player lists have Lock and Out on each row", lists.filter((x) => ["top", "value", "ceil", "cheap"].includes(x[0])).every((x) => x[1] >= 5) && lists.every((x) => x[2] > 40), JSON.stringify(lists));
  await p.click("[data-testid=dfs-spot-top]"); await p.waitForTimeout(200);
  const lockBtn = (await p.$$("[data-testid=dfs-spot-list] button[aria-label^='Lock']"))[1]; const who = (await lockBtn.getAttribute("aria-label")).replace(/^Lock /, "").replace(/ into every lineup$/, "");
  await lockBtn.click(); await p.waitForTimeout(300);
  await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(1000);
  const barSub = await p.textContent("[data-testid=dfs-buildbar]").catch(() => "");
  check("the Build bar shows while the Build button is off screen and counts the lock", /1 locked/.test(barSub) && (await visible(p, "[data-testid=dfs-go-bar]")), barSub);
  await p.locator("[data-testid=dfs-go]").scrollIntoViewIfNeeded(); await p.evaluate(() => { const r = document.querySelector("[data-testid=dfs-go]").getBoundingClientRect(); scrollBy(0, r.top - innerHeight / 2); }); await p.waitForTimeout(1100);
  check("the Build bar steps aside when the Build button itself is on screen", !(await p.$("[data-testid=dfs-go-bar]")));

  await sub(p, "Players"); await p.waitForSelector("[data-testid=dfs-pool-list]");
  const showSel = () => p.getByRole("combobox", { name: /^Show\b/ }).click();
  await showSel(); await p.getByRole("option", { name: "My locks and outs" }).click(); await p.waitForTimeout(300);
  const marked = await p.textContent("[data-testid=dfs-pool-list]");
  check("a lock made in Players to know is there on the Players page", marked.includes(who), who);
  await showSel(); await p.getByRole("option", { name: "Everyone" }).click(); await p.waitForTimeout(300);
  check("Players page: the list is open, Hidden value is there, the Build bar is always there", (await p.$$("[data-testid=dfs-pool-list] > div")).length === 40 && !!(await p.$("[data-testid=dfs-hidden]")) && (await visible(p, "[data-testid=dfs-go-bar]")));
  const salaries = async () => (await p.$$eval("[data-testid=dfs-pool-list] > div", (r) => r.slice(0, 12).map((x) => { const m = x.textContent.match(/\$([\d,]+)/); return m ? +m[1].replace(/,/g, "") : null; })));
  await p.click("[data-testid=dfs-pool-sort] >> xpath=.."); await p.getByRole("option", { name: /Salary/ }).click(); await p.waitForTimeout(300);
  const sal = await salaries(); check("phone: the player list sorts by salary", sal.every((v, i) => i === 0 || (v != null && sal[i - 1] >= v)), sal.join(", "));
  await p.click("[data-testid=dfs-pool-sort] >> xpath=.."); await p.getByRole("option", { name: /Projection/ }).click(); await p.waitForTimeout(200);

  t = Date.now(); await p.click("[data-testid=dfs-go-bar]"); await p.waitForSelector("[data-testid=dfs-set]", { timeout: 300000 }); const buildMs = Date.now() - t; await p.waitForTimeout(900);
  const L = await p.$$eval("[data-testid=dfs-lineup]", (ls) => ls.map((l) => l.textContent));
  check("Build from the Players page: back on Build with the lineups, each with the locked player", (await p.evaluate(() => location.hash)) === "#dfs" && L.length === n0 && L.every((x) => x.includes(who)), `${L.length} lineups, ${buildMs} ms`);
  const ry = await p.evaluate(() => Math.round(document.querySelector("[data-testid=dfs-results]").getBoundingClientRect().top));
  check("the lineups are brought into view and the Build bar is out of their way", ry < 300 && !(await p.$("[data-testid=dfs-go-bar]")), "top " + ry);
  await sub(p, "My lineups"); check("My lineups: saved lineups (or a note that there are none) and the check of your own lineups", ((await p.$("[data-testid=dfs-saved]")) || (await p.$("[data-testid=dfs-mine-empty]"))) && !!(await p.$("[data-testid=dfs-mine]")) && !(await p.$("[data-testid=dfs-buildbar]")));
  await sub(p, "Results"); check("Results: the report card and the record of past slates, no slate picker and no Build bar", !!(await p.$("[data-testid=dfs-report]")) && !!(await p.$("[data-testid=dfs-learn]")) && !(await p.$("[data-testid=dfs-slate]")) && !(await p.$("[data-testid=dfs-buildbar]")));
  await p.click("[data-testid=dfs-learn-toggle]"); await p.waitForTimeout(300); await sub(p, "Build"); await sub(p, "Results");
  check("an opened section stays open after a visit to another DFS page", (await p.getAttribute("[data-testid=dfs-learn-toggle]", "aria-expanded")) === "true");
  await sub(p, "Build"); check("going back to Build keeps the lineups and the lock", (await p.$$("[data-testid=dfs-lineup]")).length === n0 && !!(await p.$(`[data-testid=dfs-spot-list] button[aria-label="Lock ${who} into every lineup"][aria-pressed=true]`)));

  // Keyboard: the sub-pages are links in the tab order
  await p.focus("nav[aria-label='DFS pages'] a:has-text('Results')"); await p.keyboard.press("Enter"); await p.waitForTimeout(300);
  check("keyboard: a sub-page link opens with Enter", (await p.evaluate(() => location.hash)) === "#dfs-results");
  await sub(p, "Build");

  // Remembered on this device
  await p.click("[data-testid=dfs-mode] >> xpath=.."); await p.getByRole("option", { name: /I'll set goal and risk/ }).click();
  await p.click("[data-testid=dfs-n] >> xpath=.."); await p.getByRole("option", { name: "3", exact: true }).click();
  await p.click("[data-testid=dfs-slate] [role=combobox]"); const sd = (await p.$$eval("[role=option]", (o) => o.map((x) => x.textContent))).find((x) => /Showdown/.test(x)); await p.getByRole("option", { name: sd }).first().click(); await p.waitForTimeout(400);
  await p.reload(); await p.waitForSelector("[data-testid=dfs-slate-summary]"); await p.waitForTimeout(300);
  const after = [await p.inputValue("[data-testid=dfs-mode]"), await p.inputValue("[data-testid=dfs-n]"), await p.textContent("[data-testid=dfs-slate] [role=combobox]")];
  check("after a reload: how to build, the number of lineups and the slate are remembered", after[0] === "manual" && after[1] === "3" && after[2] === sd, after.join(" | "));
  const kept = await p.evaluate(() => localStorage.getItem("fb.dfs.prefs.v1"));
  check("what is remembered holds settings only: no lineups, locks or player names", kept && kept.length < 1500 && !/lineups|marks|"lock"|\d{5,}:/.test(kept.replace(/"slateId":"?\d+"?/, "")), kept && kept.slice(0, 200));
  check("no sideways scroll at 390 px", !(await sideScroll(p)));
  await ctx.close();

  // ---- Bad or blocked storage: the page must still open with the defaults
  ctx = await newCtx(b); await ctx.addInitScript(() => { try { localStorage.setItem("fb.dfs.prefs.v1", '{"n": 999, "mode": "evil", "risk": 7, "slateId": {"x": 1}}'); } catch (e) {} });
  p = errsOf(await ctx.newPage(), errs); await p.goto(URL0 + "#dfs"); await p.waitForSelector("[data-testid=dfs-slate-summary]");
  check("odd saved settings are ignored or capped (20 lineups at most, unknown values dropped)", (await p.inputValue("[data-testid=dfs-n]")) === "20" && (await p.inputValue("[data-testid=dfs-mode]")) === "auto", [await p.inputValue("[data-testid=dfs-n]"), await p.inputValue("[data-testid=dfs-mode]")].join(" "));
  await ctx.close();
  ctx = await newCtx(b); await ctx.addInitScript(() => { localStorage.setItem("fb.dfs.prefs.v1", "{not json"); });
  p = errsOf(await ctx.newPage(), errs); await p.goto(URL0 + "#dfs"); await p.waitForSelector("[data-testid=dfs-slate-summary]");
  check("saved settings that are not readable: the page opens with the defaults", (await p.inputValue("[data-testid=dfs-n]")) === "5"); await ctx.close();
  ctx = await newCtx(b); await ctx.addInitScript(() => { const no = () => { throw new Error("storage off"); }; Storage.prototype.getItem = no; Storage.prototype.setItem = no; });
  p = errsOf(await ctx.newPage(), []); const blockedErrs = []; p.on("pageerror", (e) => blockedErrs.push(String(e))); await p.goto(URL0 + "#dfs"); await p.waitForSelector("[data-testid=dfs-slate-summary]", { timeout: 20000 }).catch(() => {});
  await p.click("[data-testid=dfs-n] >> xpath=..").catch(() => {}); await p.getByRole("option", { name: "2", exact: true }).click().catch(() => {}); await p.waitForTimeout(300);
  check("storage blocked (private window): the slate is still picked and changing a setting works", !!(await p.$("[data-testid=dfs-slate-summary]")) && (await p.inputValue("[data-testid=dfs-n]")) === "2" && !blockedErrs.some((e) => /prefs|storage off/.test(e)), blockedErrs.join(" | ").slice(0, 200));
  await ctx.close();

  // ---- Deep link straight to a sub-page
  ctx = await newCtx(b); p = errsOf(await ctx.newPage(), errs); await p.goto(URL0 + "#dfs-players"); await p.waitForSelector("[data-testid=dfs-pool-list]", { timeout: 20000 }).catch(() => {});
  const cur = await p.$$eval("nav[aria-label='DFS pages'] a[aria-current=page]", (a) => a.map((x) => x.textContent));
  const mainSel = await p.$$eval("#main-nav button", (bs) => bs.filter((x) => x.classList.contains("Mui-selected")).map((x) => x.textContent));
  check("a link straight to #dfs-players opens the Players page inside the DFS tab", !!(await p.$("[data-testid=dfs-pool-list]")) && cur.join() === "Players" && mainSel.join().includes("DFS"), cur.join() + " / " + mainSel.join());
  await ctx.close();

  // ---- Widths, every sub-page: no sideways scroll; accessibility basics on each
  const widths = {}; const names = [], smalls = []; let under44 = 0, buttons = 0;
  for (const w of [320, 390, 820, 1024, 1440]) {
    ctx = await newCtx(b, { viewport: { width: w, height: 900 } }); p = errsOf(await ctx.newPage(), errs); await p.goto(URL0 + "#dfs"); await p.waitForSelector("[data-testid=dfs-slate-summary]");
    widths[w] = {};
    for (const [hash] of PAGES) { await p.evaluate((h) => { location.hash = h; }, hash); await p.waitForTimeout(500); widths[w][hash] = await sideScroll(p);
      if (w === 390 || w === 1440) { const a = await a11y(p); names.push(...a.noName.map((x) => `${w} ${hash}: ${x}`)); smalls.push(...a.small.map((x) => `${w} ${hash}: ${x}`)); under44 += a.under44; buttons += a.buttons; } }
    if (w === 820 || w === 1440) { await p.evaluate(() => { location.hash = "dfs"; }); await p.waitForTimeout(400);
      widths[w].cols = await p.evaluate(() => getComputedStyle(document.querySelector("[data-testid=dfs-top]")).gridTemplateColumns.split(" ").length);
      if (w === 1440) await p.screenshot({ path: path.join(OUT, "ux_build_1440.png") }); }
    if (w === 320) { await p.evaluate(() => { location.hash = "dfs"; }); await p.waitForTimeout(400); await p.screenshot({ path: path.join(OUT, "ux_build_320.png") }); }
    await ctx.close();
  }
  check("no sideways scroll on any DFS sub-page at 320, 390, 820, 1024 and 1440 px", Object.values(widths).every((o) => PAGES.every(([h]) => o[h] === false)), JSON.stringify(widths));
  check("Build page: one column up to tablet width, slate and contest beside Players to know on a wide screen", widths[820].cols === 1 && widths[1440].cols === 2, `820: ${widths[820].cols} · 1440: ${widths[1440].cols}`);
  check("every control has a name a screen reader can read", names.length === 0, names.slice(0, 5).join(" || "));
  check("no button smaller than 24 px (the WCAG 2.2 minimum)", smalls.length === 0, smalls.slice(0, 6).join(" || "));
  console.log(`info: ${under44} of ${buttons} buttons (phone and desktop, all four sub-pages) are under 44 px tall`);

  // ---- Light and dark: text contrast on the Build page after a build
  for (const scheme of ["light", "dark"]) {
    ctx = await newCtx(b, { colorScheme: scheme }); p = errsOf(await ctx.newPage(), errs); await p.goto(URL0 + "#dfs"); await p.waitForSelector("[data-testid=dfs-slate-summary]");
    await p.click("[data-testid=dfs-go]"); await p.waitForSelector("[data-testid=dfs-set]", { timeout: 300000 }); await p.waitForTimeout(600);
    for (const s of ["[data-testid=dfs-slate-games-why]", "[data-testid=dfs-more]"]) { await p.click(s).catch(() => {}); await p.waitForTimeout(300); }
    const c = await contrast(p); if (scheme === "dark") await p.screenshot({ path: path.join(OUT, "ux_build_dark_390.png") });
    const dark = /rgb\((\d+), (\d+), (\d+)\)/.exec(c.bodyBg); const bodyLum = dark ? (+dark[1] + +dark[2] + +dark[3]) / 3 : 255;
    check(`${scheme} mode: text meets 4.5:1 contrast (3:1 for large text)${scheme === "dark" ? " on a dark page" : ""}`, c.fails === 0 && (scheme === "light" || bodyLum < 60), `${c.n} pieces of text checked; ${c.fails} below: ${c.worst.join(" | ")} · page ${c.bodyBg}`);
    await ctx.close();
  }

  check("no page errors", errs.length === 0, errs.join(" | "));
  console.log(`${res.filter(Boolean).length} of ${res.length} checks passed`); await b.close(); process.exit(res.every(Boolean) ? 0 : 1);
})().catch((e) => { console.error("FAILED", e); process.exit(2); });
