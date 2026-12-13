// Merge check of Dec 13 2026: today's Build all ("cur", prize money back) against the two queue entries' variants on the
// same slates and the same assumed field. Adds up four row files:
//   node research/multi_contest/dec13_sum.js research/multi_contest/dec13_as_live_26_rows.jsonl \
//     research/multi_contest/low_replay_rows.jsonl research/multi_contest/dec13_new_slates_risk_rows.jsonl \
//     research/multi_contest/dec13_new_slates_low_rows.jsonl
const fs = require("fs"); const rd = (f) => fs.readFileSync(f, "utf8").split("\n").filter((l) => l.startsWith("{")).map(JSON.parse);
const [cur26, low26, riskNew, lowNew] = process.argv.slice(2).map(rd);
const key = (r) => r.wk + " " + r.game, m = new Map();
for (const r of low26) m.set(key(r), { set: "26", chiplead: r.chiplead, lowqb: r.lowqb });
for (const r of cur26) { if (!m.has(key(r))) throw new Error("no low row for " + key(r)); m.get(key(r)).cur = r.cur; }
for (const r of lowNew) m.set(key(r), { set: "new", chiplead: r.chiplead, lowqb: r.lowqb });
for (const r of riskNew) { m.get(key(r)).cur = r.cur; m.get(key(r)).chip = r.chip; }
const tot = (rows, v) => { let back = 0, cap = 0, cash = 0, n = 0, pos = 0; for (const r of rows) { const x = r[v]; if (!x || typeof x !== "object") continue; n++; back += x.back; cap += Math.min(x.back, 200); cash += x.cash; if (x.back >= 44) pos++; } return `${v.padEnd(9)} slates ${n} | back $${back.toFixed(0)} of $${44 * n} | capped at $200 a slate $${cap.toFixed(0)} | cashes ${cash} of ${6 * n} | slates that paid the $44 back ${pos}`; };
for (const [name, f] of [["the 26 slates of the low-score replay", (r) => r.set === "26"], ["the 9 slates that finished Dec 13", (r) => r.set === "new"], ["all 35", () => true]]) {
  const rows = [...m.values()].filter(f); console.log("\n" + name); for (const v of ["cur", "chip", "chiplead", "lowqb"]) console.log("  " + tot(rows, v)); }
// slate by slate: as built against today's
let up = 0, down = 0, same = 0; for (const r of m.values()) { const d = r.lowqb.back - r.cur.back; if (Math.abs(d) < 0.005) same++; else if (d > 0) up++; else down++; }
console.log(`\nslate by slate, as built (lowqb) against today's (cur): more money back on ${up}, less on ${down}, the same on ${same}`);
const big = [...m.entries()].filter(([, r]) => r.cur.back >= 200 || r.lowqb.back >= 200 || r.chiplead.back >= 200).map(([k, r]) => `${k}: cur $${r.cur.back}, chiplead $${r.chiplead.back}, lowqb $${r.lowqb.back}`); console.log("slates with $200 or more in any variant:\n  " + big.join("\n  "));
