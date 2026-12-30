// Puts photo answers on the website without the archive: updates public/data/photo-list.js only. File names wait for the computer with the files.
// Usage: node scripts/photos-to-site.mjs <photo-updates.json | new-files.json | catalog-answers.json> [--apply]      Without --apply it only shows the plan.
// Writes details the same way as apply_photo_updates.py.
import { readFileSync, writeFileSync } from "node:fs";
const data = JSON.parse(readFileSync(process.argv[2], "utf8")), apply = process.argv.includes("--apply"), path = new URL("../public/data/photo-list.js", import.meta.url);
const text = readFileSync(path, "utf8"), FH = {}, OPEN = "window.FH.photoList = [\n", UNKNOWN = "Someone in this photo is not named yet.", NOBODY = "no-people";
new Function("window", text)({ FH });
const by = new Map(FH.photoList.map((x) => [x.n, x])), gone = new Set(), flat = (v) => (Array.isArray(v) ? [...v].sort().join("|") : v || ""), show = (v) => (Array.isArray(v) ? v.join("; ") : v) || "(empty)";
const DATE = /^(\d{4}(-\d\d){0,2}|\d{3}0s|\d{4}c|\d{4}(or|to)\d{4})?$/;
let bad = 0;
for (const u of data.photos || data.files) {
  const x = by.get(u.n), warn = (t) => { bad++; console.log("   !! " + t); };
  console.log(`${u.n}  ${u.name}`);
  if (!x) { console.log("   not on the Add context list, so nothing to change there"); continue; }
  if (u.notFamily) { warn("marked as not about the family. Ask what to do with it"); continue; }
  const was = structuredClone(x);
  for (const [k, c] of Object.entries(u.changes)) {
    if (k === "date" && !DATE.test(c.to || "")) { warn(`the date "${c.to}" is not in a form the catalog uses`); continue; }
    if (flat(x[k]) !== flat(c.from) && flat(x[k]) !== flat(c.to)) { warn(`${k}: the list says "${show(x[k])}", the answer was given for "${show(c.from)}". Skipped`); continue; }
    x[k] = c.to; if (k === "date" && flat(was.date) !== flat(c.to)) x.how = c.to ? "Told by the family" : "";
  }
  if (u.nobody && x.people.length) warn("marked as having nobody in it, but people are named");
  else if (u.nobody && !x.tags.includes(NOBODY)) x.tags = [...x.tags, NOBODY];
  if (u.type && u.type !== "photo") x.type = u.type;
  if (Object.keys(u.extra || {}).length) x.ex = { ...x.ex, ...u.extra };
  for (const s of [u.unknown && UNKNOWN, u.note && "Note from the family: " + u.note.replace(/\s+/g, " ").trim()].filter(Boolean))
    if (!(x.check || "").includes(s)) x.check = (x.check ? x.check + (/[.!?]$/.test(x.check) ? " " : ". ") : "") + s;
  for (const k of ["people", "places", "date", "desc", "tags", "check"]) if (flat(x[k]) !== flat(was[k])) console.log(`   ${k}: ${show(was[k])} -> ${show(x[k])}`);
  if (!(x.upd >= u.when)) x.upd = u.when;
  if (!x.fresh && (!x.type || x.type === "photo") && (x.people.length || x.tags.includes(NOBODY)) && x.places.length && x.date && x.desc && x.tags.length && !x.check.includes(UNKNOWN)) { gone.add(x.n); console.log("   finished, so it leaves the list"); }
  if (x.site) console.log(`   also shown on the site as ${x.site}: correct its caption in photos.js by hand`);
}
const start = text.indexOf(OPEN) + OPEN.length, end = text.indexOf("\n];", start), left = FH.photoList.filter((x) => !gone.has(x.n));
const next = text.slice(0, start) + left.map((x) => JSON.stringify(x)).join(",\n") + text.slice(end);
const check = {}; new Function("window", next)({ FH: check });
if (JSON.stringify(check.photoList) !== JSON.stringify(left)) throw new Error("the new list did not pass its check, so nothing was changed");
if (apply) writeFileSync(path, next);
console.log(`\n${apply ? "Done" : "Plan only"}. ${gone.size} finished, ${bad} to look at (!!)`);
