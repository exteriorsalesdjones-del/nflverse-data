// Browser check for queue entry dfs-150-easy (Dec 25 2026): the simple 4-step builder, sets of up to 150 lineups,
// and saving 150 lineups in parts. Written at the merge; the entry itself was never clicked through in a browser.
//
// The built page runs in the pre-installed Chromium at phone width against the live data files, with a stand-in for
// the claude.ai page runtime: one signed-in person, a downloads stand-in that keeps what the page hands over, and a
// database that keeps documents in this script (so a page reload reads what the page saved), refuses any document
// over 256,000 bytes like the real one, and can be told to fail a write. The clock is set to the data's own time.
// Expectations (which slates and contests are offered, counts, costs) are worked out here from the data files.
//
//   HTML=<built page> DATA=<folder with the live data/*.json> OUT=<folder for screenshots> node research/experiments/browser_dfs150_check.js
//   FLOWS=a,b,c,d,e picks flows (default all): a simple builder + 150 Classic, b saving and My lineups, c More options,
//   d Showdown at 20, e 150 Classic with the processor slowed 4 times, f wide screen
const { chromium } = require("playwright"); const fs = require("fs"), path = require("path");
const HTML = process.env.HTML, DATA = process.env.DATA, OUT = process.env.OUT || ".", FLOWS = (process.env.FLOWS || "a,b,c,d,e,f").split(",");
const rd = (f) => JSON.parse(fs.readFileSync(path.join(DATA, f), "utf8"));
const D = require("../../artifact/dfs.js"), dk = rd("dfs_dk.json"), NOW = process.env.NOW || dk.fetched_at, LIMIT = 256000;
const res = []; const check = (n, ok, d = "") => { res.push(!!ok); console.log((ok ? "PASS " : "FAIL ") + n + (d !== "" ? " — " + String(d).slice(0, 460) : "")); };
const note = (s) => console.log("NOTE " + s), one = (s) => (s || "").replace(/\s+/g, " ").trim(), money = (n) => "$" + Math.round(n).toLocaleString();
const etMs = (et) => Date.parse(et + ":00-05:00");   // December: Eastern Standard Time
// the same choices the page should offer (EasyBuilder in ui/src/dfs.jsx), worked out from the data
const slatesByStart = dk.slates.slice().sort((a, b) => etMs(a.start_et) - etMs(b.start_et) || b.games - a.games);
const main = dk.slates.find((s) => s.format === "classic" && /^main$/i.test(s.label) && etMs(s.start_et) > Date.parse(NOW));
const contestsOf = (id) => dk.contests.filter((c) => c.slate === id);
function easyContests(list) { const t = list.filter((c) => !D.isCash(c)), out = [], add = (c) => { if (c && !out.includes(c)) out.push(c); };
  add(t.filter((c) => +c.max_per_user >= 20 && +c.fee <= 25).sort((a, b) => (+b.prizes || 0) - (+a.prizes || 0))[0]);
  add(t.filter((c) => +c.max_per_user === 1 && +c.fee <= 25).sort((a, b) => (+b.field || 0) - (+a.field || 0))[0]);
  add(t.filter((c) => +c.max_per_user > 1 && +c.max_per_user < 20 && +c.fee <= 25).sort((a, b) => (+b.prizes || 0) - (+a.prizes || 0))[0]);
  add(list.filter((c) => D.isCash(c) && +c.fee <= 25).sort((a, b) => (+b.field || 0) - (+a.field || 0))[0]); return out; }
const EASY = [1, 3, 5, 10, 20, 50, 150], countsFor = (max) => EASY.filter((k) => k <= max).concat(EASY.includes(max) || max > 150 ? [] : [max]);

const runtime = () => { window.__saved = []; window.__long = [];
  try { new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__long.push(Math.round(e.duration)))).observe({ entryTypes: ["longtask"] }); } catch (e) { /* not supported */ }
  const snap = (s) => ({ exists: s != null, data: () => (s == null ? undefined : JSON.parse(s)) });
  const docApi = (pth) => ({ get: async () => snap(await window.__dbGet(pth)), set: async (d) => { const e = await window.__dbSet(pth, JSON.stringify(d)); if (e) throw new Error(e); },
    update: async (d) => { const s = await window.__dbGet(pth), e = await window.__dbSet(pth, JSON.stringify({ ...(s ? JSON.parse(s) : {}), ...d })); if (e) throw new Error(e); },
    delete: async () => { await window.__dbSet(pth, null); }, onSnapshot: (cb) => { window.__dbGet(pth).then((s) => cb(snap(s))); return () => {}; } });
  const db = { collection: (c) => ({ onSnapshot: (cb) => { setTimeout(() => cb({ docs: [], metadata: { fromCache: false } }), 10); return () => {}; }, doc: (id) => docApi(c + "/" + id) }), doc: docApi };
  const user = { id: async () => "u_test", canEdit: async () => false, isOwner: async () => false, can: async () => true };
  const downloads = { save: async ({ filename, data }) => { window.__saved.push({ filename, text: await data.text() }); } };
  window.claude = { use: async (k) => ({ db, user, downloads }[k] || null) }; };
const clock = (iso) => `(() => { const real = Date.now.bind(Date); const off = Date.parse("${iso}") - real(); Date.now = () => real() + off; })();`;

async function open(b, o = {}) {
  const ctx = await b.newContext({ viewport: { width: o.width || 390, height: 900 }, deviceScaleFactor: 1 }), db = o.db || { docs: {}, writes: [], fail: null }, errs = [];
  await ctx.exposeFunction("__dbGet", (p) => (p in db.docs ? db.docs[p] : null));
  await ctx.exposeFunction("__dbSet", (p, s) => { if (db.fail && db.fail(p)) return "network dropped"; if (s == null) { delete db.docs[p]; db.writes.push([p, 0]); return ""; }
    if (Buffer.byteLength(s) > LIMIT) return "document too large"; db.docs[p] = s; db.writes.push([p, Buffer.byteLength(s)]); return ""; });
  await ctx.addInitScript(clock(NOW)); await ctx.addInitScript(runtime);
  await ctx.route("**/*", async (r) => { const u = new URL(r.request().url()); if (u.hostname !== "app.local") return r.abort();
    if (u.pathname === "/" || u.pathname === "/index.html") return r.fulfill({ body: fs.readFileSync(HTML), contentType: "text/html; charset=utf-8" });
    if (u.pathname.startsWith("/data/")) { const f = path.join(DATA, path.basename(u.pathname)); if (fs.existsSync(f)) return r.fulfill({ body: fs.readFileSync(f), contentType: "application/json" }); }
    return r.fulfill({ status: 404, body: "" }); });
  const pg = await ctx.newPage();
  pg.on("pageerror", (e) => errs.push("pageerror " + e.message)); pg.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|favicon/.test(m.text())) errs.push("console " + m.text().slice(0, 200)); });
  if (o.slow) { const cdp = await ctx.newCDPSession(pg); await cdp.send("Emulation.setCPUThrottlingRate", { rate: o.slow }); }
  await pg.goto("http://app.local/index.html" + (o.hash || "#dfs")); return { ctx, pg, errs, db };
}
const T = (pg, id) => pg.locator(`[data-testid=${id}]`), has = async (pg, id) => (await T(pg, id).count()) > 0, txt = async (pg, id) => one(await T(pg, id).first().innerText().catch(() => ""));
const ids = (pg, prefix) => pg.$$eval(`[data-testid^=${prefix}]`, (els, p) => els.map((e) => ({ id: e.getAttribute("data-testid").slice(p.length), on: e.getAttribute("aria-pressed") === "true", text: e.innerText.replace(/\s+/g, " ").trim() })), prefix);
const noSideScroll = (pg) => pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
const shot = (pg, name, h = 1700) => pg.screenshot({ path: path.join(OUT, name), clip: { x: 0, y: 0, width: pg.viewportSize().width, height: h }, fullPage: true }).catch((e) => note("no screenshot " + name + ": " + e.message));
const waitEasy = async (pg) => { await T(pg, "dfs-easy").waitFor({ timeout: 60000 }); await T(pg, "dfs-easy-count").waitFor({ timeout: 60000 }); await T(pg, "dfs-easy-players").waitFor({ timeout: 60000 }); };
async function buildAndWait(pg, n) { const go = T(pg, "dfs-easy-go"); const label = one(await go.innerText()); const t0 = Date.now(); await go.click();
  const busy = await T(pg, "dfs-easy-busy").waitFor({ timeout: 15000 }).then(() => true, () => false);
  await T(pg, "dfs-results").waitFor({ timeout: 900000 }); await T(pg, "dfs-lineups").waitFor({ timeout: 60000 }); return { label, busy, ms: Date.now() - t0 }; }
const userDocs = (db) => Object.keys(db.docs).filter((p) => p.startsWith("data/users/u_test/dfs")).sort().map((p) => [p.split("/").pop(), JSON.parse(db.docs[p]), Buffer.byteLength(db.docs[p])]);
const savedCount = (db) => { const d = userDocs(db), first = d.find((x) => x[0] === "dfs"); if (!first) return 0; const gen = first[1].gen || "", k = first[1].parts || 1;
  return first[1].lineups.length + Array.from({ length: k - 1 }, (_, i) => (d.find((x) => x[0] === `dfs_p${i + 2}${gen}`) || [0, { lineups: [] }])[1].lineups.length).reduce((a, x) => a + x, 0); };

(async () => {
  const b = await chromium.launch(); let shared = null;
  console.log(`data fetched ${dk.fetched_at}; clock ${NOW}; ${dk.slates.length} DraftKings slates, ${dk.contests.length} contests; main slate ${main && main.id} (${main && main.games} games)`);

  if (FLOWS.includes("a")) { const { ctx, pg, errs, db } = await open(b); shared = db;
    await waitEasy(pg); await pg.waitForTimeout(400);
    check("the simple builder is the first thing on the Build page: \"Make your lineups in 4 steps\"", /Make your lineups in 4 steps/i.test(await txt(pg, "dfs-easy")));
    check("with More options closed, the full builder's sections are not on the page (slate and contest boxes, \"4. Build lineups\", its Build button, the intro line)", !(await has(pg, "dfs-top")) && !(await has(pg, "dfs-go")) && !(await has(pg, "dfs-mode")) && !(await has(pg, "dfs-intro")) && /More options/.test(await txt(pg, "dfs-easy-more")));
    // step 1
    const sl = await ids(pg, "dfs-easy-slate-"), wantSl = [main].concat(slatesByStart.filter((s) => s.id !== main.id)).slice(0, 4);
    check("step 1 offers 4 game choices: the picked slate first (Main, picked for you), then the next to start", JSON.stringify(sl.map((x) => +x.id)) === JSON.stringify(wantSl.map((s) => s.id)) && sl[0].on && sl.slice(1).every((x) => !x.on), sl.map((x) => x.text).join(" | "));
    check("each choice says what kind it is and when it starts", sl.every((x, i) => (wantSl[i].format === "showdown" ? /\(one game\).*Showdown: 6 players, one is captain/ : new RegExp(`\\(${wantSl[i].games} games\\).*Classic: 9 players`)).test(x.text) && /starts .* ET/.test(x.text)));
    const step1 = await txt(pg, "dfs-easy-slate"); check(`a button offers the rest: "See all ${dk.slates.length} game choices"`, step1.includes(`See all ${dk.slates.length} game choices`));
    await T(pg, "dfs-easy-slate").getByText(/See all \d+ game choices/).click(); await pg.waitForTimeout(300);
    check(`pressed, it lists all ${dk.slates.length}`, (await ids(pg, "dfs-easy-slate-")).length === dk.slates.length); await T(pg, "dfs-easy-slate").getByText("Show fewer").click(); await pg.waitForTimeout(200);
    // step 2
    const list = contestsOf(main.id), picks = easyContests(list), cs = await ids(pg, "dfs-easy-contest-");
    check(`step 2 offers ${picks.length} contests for the Main slate, worked out here from the ${list.length} in the data, then "I'm not sure"`, JSON.stringify(cs.map((x) => x.id)) === JSON.stringify(picks.map((c) => String(c.id)).concat(["typical"])), cs.map((x) => x.text).join(" | "));
    check("each contest shows its entry fee, how many people, and how many lineups each person may enter", picks.every((c, i) => cs[i].text.includes(`${money(c.fee)} to enter`) && cs[i].text.includes(`${(+c.field).toLocaleString()} people`) && cs[i].text.includes(+c.max_per_user === 1 ? "1 lineup each" : `up to ${c.max_per_user} lineups each`)));
    note("contest picked when the page opens: " + (cs.find((x) => x.on) || { text: "none" }).text);
    check(`a button offers the rest: "See all ${list.length} contests"`, (await txt(pg, "dfs-easy-all-contests")) === `See all ${list.length} contests`);
    // "I'm not sure": the typical contest, up to 150
    await T(pg, "dfs-easy-contest-typical").click(); await pg.waitForTimeout(300);
    let ns = await ids(pg, "dfs-easy-n-");
    check("with \"I'm not sure\", step 3 offers 1, 3, 5, 10, 20, 50 and 150 (max), says DraftKings takes up to 150, and shows no cost", JSON.stringify(ns.map((x) => +x.id)) === JSON.stringify(EASY) && ns[6].text === "150 (max)" && /DraftKings takes up to 150 lineups from each person/.test(await txt(pg, "dfs-easy-count")) && !(await has(pg, "dfs-easy-cost")), ns.map((x) => x.text + (x.on ? "*" : "")).join(" "));
    // the biggest multi-entry contest
    const big = picks[0], bigMax = D.maxLineups({ maxPerUser: big.max_per_user });
    await T(pg, `dfs-easy-contest-${big.id}`).click(); await pg.waitForTimeout(300); ns = await ids(pg, "dfs-easy-n-");
    check(`picking ${big.name} (up to ${big.max_per_user} each): step 3 offers ${countsFor(bigMax).join(", ")}`, JSON.stringify(ns.map((x) => +x.id)) === JSON.stringify(countsFor(bigMax)), ns.map((x) => x.text + (x.on ? "*" : "")).join(" "));
    await T(pg, `dfs-easy-n-${bigMax}`).click(); await pg.waitForTimeout(300);
    check(`choosing ${bigMax}: the cost line reads ${bigMax} × ${money(big.fee)} = ${money(bigMax * big.fee)}, and a line says big sets take longer`, (await txt(pg, "dfs-easy-cost")) === `That costs ${money(bigMax * big.fee)} to enter (${bigMax} × ${money(big.fee)}).` && /Big sets take longer: 150 can take a couple of minutes on a phone\./.test(await txt(pg, "dfs-easy-count")), await txt(pg, "dfs-easy-cost"));
    // a single-entry contest lowers the count
    const single = picks.find((c) => +c.max_per_user === 1);
    if (single) { await T(pg, `dfs-easy-contest-${single.id}`).click(); await pg.waitForTimeout(300); ns = await ids(pg, "dfs-easy-n-");
      check(`picking a single-entry contest (${single.name}) lowers the count to 1: one button, cost ${money(single.fee)}, Build button reads "Build 1 lineup"`, ns.length === 1 && ns[0].on && (await txt(pg, "dfs-easy-cost")) === `That costs ${money(single.fee)} to enter (1 × ${money(single.fee)}).` && (await txt(pg, "dfs-easy-go")) === "Build 1 lineup", (await txt(pg, "dfs-easy-cost")) + " | " + (await txt(pg, "dfs-easy-go")));
      await T(pg, `dfs-easy-contest-${big.id}`).click(); await pg.waitForTimeout(300); ns = await ids(pg, "dfs-easy-n-");
      note("back on the big contest the count stays at " + (ns.find((x) => x.on) || { id: "?" }).id + " until a number is pressed"); }
    await T(pg, `dfs-easy-n-${bigMax}`).click(); await pg.waitForTimeout(300);
    // step 4
    let ps = await ids(pg, "dfs-easy-p-"); const pts = ps.map((x) => +(/about (\d+) points/.exec(x.text) || [0, -1])[1]);
    check("step 4 lists 8 players, highest projection first, each with Must have and Leave out", ps.length === 8 && pts.every((v, i) => v >= 0 && (!i || v <= pts[i - 1])) && ps.every((x) => /Must have/.test(x.text) && /Leave out/.test(x.text)), ps.map((x) => x.text.replace(/ Must have.*/, "")).join(" | "));
    await T(pg, "dfs-easy-players").getByText("Show more players").click(); await pg.waitForTimeout(300);
    check("\"Show more players\" lists 30", (await ids(pg, "dfs-easy-p-")).length === 30); await T(pg, "dfs-easy-players").getByText("Show fewer players").click(); await pg.waitForTimeout(200);
    const lock = ps[0], out = ps[1], nameOf = (x) => x.text.split(/ (QB|RB|WR|TE|DST|K) · /)[0];
    await T(pg, `dfs-easy-p-${lock.id}`).getByRole("button", { name: "Must have" }).click(); await T(pg, `dfs-easy-p-${out.id}`).getByRole("button", { name: "Leave out" }).click(); await pg.waitForTimeout(300);
    ps = await ids(pg, "dfs-easy-p-"); check(`tapping Must have on ${nameOf(lock)} and Leave out on ${nameOf(out)} marks them`, /✓ Must have/.test(ps[0].text) && /✓ Left out/.test(ps[1].text));
    check("nothing runs off the side of a phone-width screen", await noSideScroll(pg)); await shot(pg, "dfs150_easy_phone.png", 2600);
    // build
    const r = await buildAndWait(pg, bigMax);
    check(`the big button read "Build ${bigMax} lineups"; pressed, a progress bar showed and the lineups arrived`, r.label === `Build ${bigMax} lineups` && r.busy, `${(r.ms / 1000).toFixed(1)} s at full speed in this container`);
    const cards = await pg.locator("[data-testid=dfs-lineups] > *").count(), more = await txt(pg, "dfs-more-lineups"), top = await txt(pg, "dfs-top-actions");
    check(`${bigMax} lineups: 12 cards shown, then "Show 20 more lineups (${bigMax - 12} not shown)" and "Show all ${bigMax}"`, cards === 12 && more.includes(`Show 20 more lineups (${bigMax - 12} not shown)`) && more.includes(`Show all ${bigMax}`), cards + " cards | " + more);
    check(`Download and Save are also at the top: "Download all ${bigMax} for DraftKings", "Save in the app"`, top.includes(`Download all ${bigMax} for DraftKings`) && top.includes("Save in the app"), top);
    const ap = await txt(pg, "dfs-auto-picked"), words = /\(([^;]*);/.exec(ap), sum = words ? (words[1].match(/\d+/g) || []).reduce((a, x) => a + +x, 0) : 0;
    check(`the simple Build used "Builder decides"; its note counts ${bigMax} lineups and says the setups were compared with 20 lineups each (wording fixed at the merge)`, sum === bigMax && /each with 20 lineups to keep the build quick/.test(ap) && /not compared at full size/.test(ap), ap);
    const setText = await txt(pg, "dfs-set");
    check(`${nameOf(lock)} is in every lineup and ${nameOf(out)} in none (the set's exposure line)`, setText.includes(`${nameOf(lock)} ${bigMax}/${bigMax}`) && !new RegExp(nameOf(out).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + " \\d+/").test(setText), (/Player exposure:[^.]*/.exec(setText) || [""])[0].slice(0, 200));
    check("the results fit a phone-width screen", await noSideScroll(pg)); await shot(pg, "dfs150_results_phone.png", 2400);
    await T(pg, "dfs-more-lineups").getByText(/Show 20 more lineups/).click(); await pg.waitForTimeout(500);
    const c32 = await pg.locator("[data-testid=dfs-lineups] > *").count(); const tAll = Date.now(); await T(pg, "dfs-more-lineups").getByText(`Show all ${bigMax}`).click();
    await pg.waitForFunction((n) => document.querySelectorAll("[data-testid=dfs-lineups] > *").length === n, bigMax, { timeout: 120000 });
    check(`"Show 20 more" shows 32 cards; "Show all ${bigMax}" shows every one`, c32 === 32 && !(await has(pg, "dfs-more-lineups")), `all ${bigMax} cards drawn in ${((Date.now() - tAll) / 1000).toFixed(1)} s`);
    // the upload file
    await T(pg, "dfs-export-top").click(); await pg.waitForFunction(() => window.__saved.length > 0, null, { timeout: 30000 }).catch(() => {});
    const files = await pg.evaluate(() => window.__saved), rows = files.length ? files[0].text.trim().split(/\r?\n/).slice(1).filter((x) => x.trim()) : [];
    check(`the download is one file with ${bigMax} different lineups; every one has ${nameOf(lock)} (DraftKings id ${lock.id}) and none has ${nameOf(out)} (${out.id})`, files.length === 1 && rows.length === bigMax && new Set(rows).size === bigMax && rows.every((x) => x.includes(lock.id)) && !rows.some((x) => x.includes(out.id)), files.length ? `${files[0].filename}: ${rows.length} rows` : "no file");
    // save
    await T(pg, "dfs-save-top").click(); const saved = await pg.getByText(new RegExp(`${bigMax} lineups saved in the app`)).first().waitFor({ timeout: 30000 }).then(() => true, () => false);
    const docs = userDocs(db), first = docs.find((x) => x[0] === "dfs");
    check(`"Save in the app" keeps all ${bigMax}: spread over ${docs.length} documents, each under the 256 KB limit, the first one written last`, saved && first && first[1].parts >= 2 && savedCount(db) === bigMax && docs.every((x) => x[2] <= LIMIT) && db.writes[db.writes.length - 1][0].endsWith("/dfs"), docs.map((x) => `${x[0]} ${x[1].lineups.length} lineups ${Math.round(x[2] / 1000)} KB`).join(", "));
    check("only the person's own lineup documents were written", db.writes.every((w) => /^data\/users\/u_test\/dfs(_p\d+b?)?$/.test(w[0])), [...new Set(db.writes.map((w) => w[0]))].join(", "));
    check("no page errors in this flow", errs.length === 0, errs.slice(0, 3).join(" | ")); const long = await pg.evaluate(() => window.__long); note(`longest stretches the page was busy: ${long.sort((a, b) => b - a).slice(0, 4).join(", ")} ms`);
    await ctx.close(); }

  if (FLOWS.includes("b") && shared) { const db = shared, n0 = savedCount(db); let { ctx, pg, errs } = await open(b, { db, hash: "#dfs-mine" });
    const t0 = Date.now(); await pg.waitForFunction((n) => document.querySelectorAll("[data-testid=dfs-saved-lineup]").length >= n, n0, { timeout: 120000 }).catch(() => {});
    const shown = await T(pg, "dfs-saved-lineup").count();
    check(`after a reload, My lineups shows all ${n0} saved lineups (read back from the parts)`, shown === n0, `${shown} shown, ${((Date.now() - t0) / 1000).toFixed(1)} s to appear`);
    check("My lineups with that many fits a phone-width screen", await noSideScroll(pg)); await shot(pg, "dfs150_mine_phone.png", 1700);
    // a save that fails at the last write: nothing is lost
    db.fail = (p) => p.endsWith("/dfs"); const w0 = db.writes.length;
    await T(pg, "dfs-saved-lineup").first().getByRole("button", { name: "Remove" }).click(); const told = await pg.getByText(/Could not save/).first().waitFor({ timeout: 30000 }).then(() => true, () => false); db.fail = null;
    check("removing a lineup while the last write fails: the page says it could not save, and what is stored still holds every lineup", told && savedCount(db) === n0, `stored ${savedCount(db)}; written before the failure: ${db.writes.slice(w0).map((w) => w[0].split("/").pop()).join(", ") || "nothing"}`);
    await ctx.close(); ({ ctx, pg, errs } = await open(b, { db, hash: "#dfs-mine" }));
    await pg.waitForFunction((n) => document.querySelectorAll("[data-testid=dfs-saved-lineup]").length >= n, n0, { timeout: 120000 }).catch(() => {});
    check(`a reload after that failed save still shows all ${n0}`, (await T(pg, "dfs-saved-lineup").count()) === n0);
    await T(pg, "dfs-saved-lineup").first().getByRole("button", { name: "Remove" }).click(); await pg.waitForFunction((n) => document.querySelectorAll("[data-testid=dfs-saved-lineup]").length === n, n0 - 1, { timeout: 30000 }).catch(() => {}); await pg.waitForTimeout(1500);
    const docs = userDocs(db), first = docs.find((x) => x[0] === "dfs");
    check(`removing one when the save works: ${n0 - 1} stored, on the other set of part documents, and the replaced parts are emptied`, savedCount(db) === n0 - 1 && first[1].gen === "b" && docs.filter((x) => /^dfs_p\d+$/.test(x[0])).every((x) => x[1].lineups.length === 0), docs.map((x) => `${x[0]} ${x[1].lineups.length}`).join(", "));
    await ctx.close(); ({ ctx, pg, errs } = await open(b, { db, hash: "#dfs-mine" }));
    await pg.waitForFunction((n) => document.querySelectorAll("[data-testid=dfs-saved-lineup]").length >= n, n0 - 1, { timeout: 120000 }).catch(() => {});
    check(`and a reload shows ${n0 - 1}`, (await T(pg, "dfs-saved-lineup").count()) === n0 - 1); check("no page errors in this flow", errs.length === 0, errs.slice(0, 3).join(" | ")); await ctx.close(); }

  if (FLOWS.includes("c")) { let { ctx, pg, errs, db } = await open(b); await waitEasy(pg);
    await T(pg, "dfs-easy-more").click(); await pg.waitForTimeout(600);
    check("\"More options\" shows the full builder as before: the slate and contest boxes, \"4. Build lineups\" with How to build and Lineups, its Build button, the intro line", (await has(pg, "dfs-top")) && (await has(pg, "dfs-mode")) && (await has(pg, "dfs-n")) && (await has(pg, "dfs-go")) && /Up to 150 DraftKings or FanDuel lineups/.test(await txt(pg, "dfs-intro")) && (await txt(pg, "dfs-easy-more")) === "Hide more options");
    await T(pg, "dfs-easy-contest-typical").click(); await pg.waitForTimeout(300);
    const nNow = +(await T(pg, "dfs-n").inputValue()); await T(pg, "dfs-n").locator("xpath=..").click(); await pg.waitForTimeout(400);
    const opts = (await pg.$$eval("li[role=option]", (els) => els.map((e) => +e.innerText))), want = [...new Set(D.LINEUP_COUNTS.concat(Array.from({ length: 20 }, (_, i) => i + 1), [nNow]))].sort((a, x) => a - x);
    check("the Lineups menu offers every number to 20 as the live page does (put back at the merge), then 25, 30, 40, 50, 75, 100, 125, 150", JSON.stringify(opts) === JSON.stringify(want), opts.join(" "));
    await pg.locator("li[role=option]", { hasText: /^150$/ }).click(); await pg.waitForTimeout(400);
    await T(pg, "dfs-mode").locator("xpath=..").click(); await pg.waitForTimeout(300); await pg.locator("li[role=option]", { hasText: "Builder decides" }).click(); await pg.waitForTimeout(400);
    const an = await txt(pg, "dfs-auto-note"); check("at 150 the \"Builder decides\" note says the ways are tried at 20 lineups and the winner built at 150 (wording fixed at the merge)", /ways of building 20 lineups/.test(an) && /then builds all 150 lineups that way/.test(an), an.slice(0, 260));
    await T(pg, "dfs-mode").locator("xpath=..").click(); await pg.waitForTimeout(300); await pg.locator("li[role=option]", { hasText: "Build styles" }).click(); await pg.waitForTimeout(500);
    if (await has(pg, "dfs-style-set")) { await T(pg, "dfs-style-set").locator("xpath=..").click(); await pg.waitForTimeout(300); await pg.locator("li[role=option]").filter({ hasText: /mix|each/i }).first().click().catch(() => {}); await pg.waitForTimeout(400); }
    const sc = await has(pg, "dfs-style-counts"), sl = await has(pg, "dfs-style-list");
    if (sc || sl) check("with a mix of styles at 150, the page asks how many Safe and Upside (All in takes the rest), not 150 boxes", sc && !sl && /All in: \d+ \(the rest of the 150\)/.test(await txt(pg, "dfs-style-n-allin")), await txt(pg, "dfs-style-counts")); else note("style mix not reached in this run (no style-set control found)");
    check("the full builder fits a phone-width screen", await noSideScroll(pg));
    await ctx.close(); ({ ctx, pg, errs } = await open(b, { db })); await waitEasy(pg); await pg.waitForTimeout(500);
    note("after a reload (a new browser profile here, so the device's memory of More options starts empty): More options is " + ((await has(pg, "dfs-top")) ? "open" : "closed"));
    await T(pg, "dfs-easy-more").click(); await pg.waitForTimeout(400); await pg.reload(); await waitEasy(pg); await pg.waitForTimeout(500);
    check("More options is remembered on the device: still open after a reload; \"Hide more options\" closes it", (await has(pg, "dfs-top")) && (await T(pg, "dfs-easy-more").click(), await pg.waitForTimeout(400), !(await has(pg, "dfs-top")) && !(await has(pg, "dfs-go"))));
    check("no page errors in this flow", errs.length === 0, errs.slice(0, 3).join(" | ")); await ctx.close(); }

  if (FLOWS.includes("d")) { const sd = slatesByStart.find((s) => s.format === "showdown" && etMs(s.start_et) > Date.parse(NOW) && easyContests(contestsOf(s.id)).some((c) => +c.max_per_user > 12 && +c.max_per_user <= 20)) || slatesByStart.find((s) => s.format === "showdown");
    const { ctx, pg, errs } = await open(b); await waitEasy(pg); await T(pg, "dfs-easy-slate").getByText(/See all \d+ game choices/).click(); await pg.waitForTimeout(300);
    await T(pg, `dfs-easy-slate-${sd.id}`).click(); await waitEasy(pg); await pg.waitForTimeout(600);
    const picks = easyContests(contestsOf(sd.id)), cs = await ids(pg, "dfs-easy-contest-");
    check(`one game (${sd.label}): step 2 offers that game's contests`, JSON.stringify(cs.map((x) => x.id)) === JSON.stringify(picks.map((c) => String(c.id)).concat(["typical"])), cs.map((x) => x.text).join(" | ").slice(0, 300));
    const c20 = picks.filter((c) => +c.max_per_user > 12 && +c.max_per_user <= 20).sort((a, x) => x.max_per_user - a.max_per_user)[0], mx = c20 ? D.maxLineups({ maxPerUser: c20.max_per_user }) : 0;
    if (!c20) { note("no offered contest on " + sd.label + " takes 13 to 20 lineups each; flow d stops here"); await ctx.close(); } else {
    await T(pg, `dfs-easy-contest-${c20.id}`).click(); await pg.waitForTimeout(300); const ns = await ids(pg, "dfs-easy-n-");
    check(`a contest that takes up to ${mx} each: step 3 offers ${countsFor(mx).join(", ")} and says so`, JSON.stringify(ns.map((x) => +x.id)) === JSON.stringify(countsFor(mx)) && (await txt(pg, "dfs-easy-count")).includes(`This contest takes up to ${mx} lineups from each person.`) && (EASY.includes(mx) || ns[ns.length - 1].text === `${mx} (max)`), ns.map((x) => x.text).join(" "));
    await T(pg, `dfs-easy-n-${mx}`).click(); await pg.waitForTimeout(300); const r = await buildAndWait(pg, mx);
    const cards = await pg.locator("[data-testid=dfs-lineups] > *").count(), ap = await txt(pg, "dfs-auto-picked");
    check(`${mx} Showdown lineups built: 12 cards then ${mx - 12} more to show; at ${mx} the setups are compared at full size, and the note says nothing about 20`, cards === 12 && (await txt(pg, "dfs-more-lineups")).includes(`(${mx - 12} not shown)`) && ap.length > 0 && !/each with 20 lineups/.test(ap), `${(r.ms / 1000).toFixed(1)} s | ${ap.slice(0, 200)}`);
    check("no page errors in this flow", errs.length === 0, errs.slice(0, 3).join(" | ")); await ctx.close(); } }

  if (FLOWS.includes("e")) { const { ctx, pg, errs } = await open(b, { slow: 4 }); await waitEasy(pg); await T(pg, "dfs-easy-contest-typical").click(); await pg.waitForTimeout(500); await T(pg, "dfs-easy-n-150").click(); await pg.waitForTimeout(500);
    const r = await buildAndWait(pg, 150), cards = await pg.locator("[data-testid=dfs-lineups] > *").count(), long = (await pg.evaluate(() => window.__long)).sort((a, x) => x - a);
    check("150 Classic lineups on the Main slate with the processor slowed 4 times (a stand-in for a phone): built", cards === 12 && errs.length === 0, `${(r.ms / 1000).toFixed(0)} s; the page's line now reads "150 can take a couple of minutes on a phone" (changed at the merge from "about a minute"); longest busy stretches ${long.slice(0, 3).join(", ")} ms`);
    await ctx.close(); }

  if (FLOWS.includes("f")) { const { ctx, pg, errs } = await open(b, { width: 1280 }); await waitEasy(pg); await pg.waitForTimeout(400);
    check("on a wide screen the simple builder shows the same four steps, with no page errors", /Make your lineups in 4 steps/i.test(await txt(pg, "dfs-easy")) && (await ids(pg, "dfs-easy-slate-")).length === 4 && (await ids(pg, "dfs-easy-p-")).length === 8 && errs.length === 0 && (await noSideScroll(pg)), errs.slice(0, 2).join(" | "));
    await shot(pg, "dfs150_easy_wide.png", 1500); await ctx.close(); }

  await b.close(); const ok = res.filter(Boolean).length; console.log(`\n${ok} of ${res.length} checks passed`); process.exit(ok === res.length ? 0 : 1);
})().catch((e) => { console.error("check stopped: " + (e && e.stack || e)); process.exit(2); });
