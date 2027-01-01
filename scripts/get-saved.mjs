// Reads what the family has saved and writes the files README.md explains how to apply. Changes nothing.
// Usage: node --env-file=.env.local scripts/get-saved.mjs <folder> [--for website|files]
// Each answer is tracked twice, in sync/website.json and sync/files.json, because the website and the family's files are on two computers.
// "website" (the default) lists what the website still needs. "files" lists what the local files still need, even when the website is done.
// batch.json says which answers were listed. Pass it to scripts/mark-done.mjs once they are applied.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { neon } from "@neondatabase/serverless";
const out = process.argv[2], at = process.argv.indexOf("--for"), side = at < 0 ? "website" : process.argv[at + 1];
if (!["website", "files"].includes(side)) { console.error("--for must be website or files"); process.exit(1); }
if (!process.env.DATABASE_URL) { console.error("DATABASE_URL is not set. This computer needs a .env.local file with that one line in it."); process.exit(1); }
if (!out || out.startsWith("--")) { console.error("Say which folder to write to, for example archive-log/saved"); process.exit(1); }
const FH = {}, load = (f) => new Function("window", readFileSync(new URL(`../public/data/${f}.js`, import.meta.url), "utf8"))({ FH });
["questions", "reviews", "photo-list", "checks"].forEach(load);
const readSync = (f) => JSON.parse(readFileSync(new URL(`../sync/${f}.json`, import.meta.url), "utf8"));
const siteDone = readSync("website"), filesDone = readSync("files"), settled = readSync("settled-questions");
const sql = neon(process.env.DATABASE_URL), key = (r) => r.kind + " " + r.id, iso = (r) => new Date(r.at).toISOString();
const [now, past] = await Promise.all([sql`select kind, id, body, at from entries order by at`, sql`select kind, id, body, at from history where body is not null order by at, n`]);
const siteHas = (r) => (siteDone[key(r)] || []).includes(iso(r));

// Once the website has used a photo answer, a second answer about that photo replaces it in the database. So the files side also reads the versions the website used.
const forFiles = () => {
  const all = new Map(), add = (r) => { if (r.kind !== "approval" && !(filesDone[key(r)] >= iso(r))) all.set(key(r), (all.get(key(r)) || new Map()).set(iso(r), r)); };
  past.filter(siteHas).forEach(add);
  now.filter((r) => r.body).forEach(add);
  return [...all.values()].map((v) => { const list = [...v.values()].sort((a, b) => (iso(a) < iso(b) ? -1 : 1)); return { ...list.at(-1), versions: list }; });
};
const checks = side === "files" ? [...FH.checks, ...settled.filter((q) => !FH.checks.some((x) => x.id === q.id))] : FH.checks;
const files = forFiles(), rows = side === "files" ? files : now.filter((r) => r.body && !siteHas(r));
const batch = {}, use = (r) => { if (r) batch[key(r)] = iso(r); };
const of = (k) => rows.filter((r) => r.kind === k), exported = new Date().toISOString();
const save = (name, data) => writeFileSync(join(out, name), JSON.stringify(data, null, 2));
mkdirSync(out, { recursive: true });

const saved = Object.fromEntries(of("answer").map((r) => [r.id, r.body]));
const asked = side === "files" ? [...FH.questions, ...FH.answered.map((q) => ({ ...q, site: q.answer }))] : FH.questions;
const answers = asked.filter((q) => saved[q.id]).map((q) => ({ id: q.id, question: q.q, choice: saved[q.id].pick || null, answer: (saved[q.id].text || "").trim(), site: q.site, docs: q.site ? q.docs : undefined }));
// Answers whose question has since left the site still matter to the files.
if (side === "files") of("answer").filter((r) => !answers.some((a) => a.id === r.id) && !checks.some((q) => q.id === r.id))
  .forEach((r) => answers.push({ id: r.id, question: null, choice: r.body.pick || null, answer: (r.body.text || "").trim() }));
of("answer").filter((r) => answers.some((a) => a.id === r.id)).forEach(use);

// Names and dates. `photos` is ready for apply_photo_updates.py. `read` needs someone to read the answer and fill in the changes first.
const ready = [], read = [];
// A new name takes the place of the one it replaces, because the first person named decides the folder.
const swap = (now, del, add) => {
  const at = now.findIndex((p) => del.includes(p)), left = now.filter((p) => !del.includes(p)), more = add.filter((p) => !left.includes(p));
  left.splice(at < 0 ? left.length : at, 0, ...more);
  return left;
};
checks.forEach((q) => {
  const a = saved[q.id], text = (a?.text || "").trim(), row = rows.find((r) => r.kind === "answer" && r.id === q.id);
  if (!a || (!a.pick && !text)) return;
  use(row);
  const set = !text && q.opts.find((o) => o.says === a.pick)?.set, said = [a.pick, text].filter(Boolean).join(". ");
  const photos = q.files.map((f) => {
    const changes = {}, people = set && swap(f.people, set.del || [], set.add || []);
    if (set?.date && set.date !== f.date) changes.date = { from: f.date, to: set.date };
    if (people && people.join() !== f.people.join()) changes.people = { from: f.people, to: people };
    if (set?.places && f.places) changes.places = { from: f.places, to: [...new Set([...f.places, ...set.places])] };
    if (set && f.check) changes.check = { from: f.check, to: "" }; // the doubt this question came from
    return { n: f.n, name: f.name, folder: f.folder, changes, note: `${q.q} ${said}`, newName: f.name, when: new Date(row.at).toISOString(), check: q.id, answer: said, to: f.to, extra: set?.ex ? f.ex : undefined };
  });
  if (set) ready.push(...photos); else read.push({ id: q.id, question: q.q, tip: q.tip, choice: a.pick || null, answer: text, photos });
});
save("family-answers.json", { exported, answers });
save("catalog-answers.json", { kind: "mueller-photo-updates", exported, photos: ready, read });

const done = new Set(FH.reviewed.notes.map((n) => n.id)), notes = of("note").map((r) => r.body).filter((n) => side === "files" || !done.has(n.id));
of("note").filter((r) => notes.includes(r.body)).forEach(use);
const approved = of("approval").filter((r) => !(FH.reviewed.approved[r.id]?.when >= r.body.when)).map((r) => ({ page: r.id, when: r.body.when, print: r.body.print, withdrawn: !!r.body.off }));
of("approval").filter((r) => approved.some((a) => a.page === r.id)).forEach(use);
save("family-review.json", { kind: "mueller-family-review", exported, notes, approved });

// The same shape as record() in public/js/photos.js.
const list = new Map(FH.photoList.map((r) => [String(r.n), r])), FIELDS = ["people", "places", "date", "desc", "tags", "check"];
const photos = of("photo").filter((r) => side === "files" || !(list.get(r.id)?.upd >= r.body.when)).map((row) => {
  const { id } = row, all = (row.versions || [row]).map((v) => v.body), changes = {};
  // Later versions hold only what changed since, so they are added together. `rec` is what the files had when the answer was given.
  const d = Object.assign({}, ...all, { rec: all[0].rec, ex: Object.assign({}, ...all.map((v) => v.ex)), note: [...new Set(all.map((v) => v.note).filter(Boolean))].join("\n") });
  const r = side === "files" ? { n: +id, ...list.get(id), ...d.rec } : { n: +id, ...d.rec, ...list.get(id) };
  FIELDS.forEach((k) => { const first = all.find((v) => k in v); if (first) changes[k] = { from: side === "files" ? first.rec?.[k] ?? r[k] : r[k], to: d[k] }; });
  use(row);
  return { n: r.n, name: r.name, folder: r.folder, was: r.was, wasFolder: r.wasFolder, type: d.type || r.type || "photo", extra: { ...r.ex, ...d.ex }, notFamily: !!d.skip, fresh: !!r.fresh, changes, nobody: (d.tags || r.tags || []).includes("no-people"), unknown: !!d.unknown,
    note: [d.note, d.dateText && "Date, as typed: " + d.dateText].filter(Boolean).join("\n"), newName: d.newName || r.name, when: d.when };
});
// Files that are not in the catalog yet need an entry before a change can be applied, so they get their own list.
save("photo-updates.json", { kind: "mueller-photo-updates", exported, photos: photos.filter((p) => !p.fresh) });
save("new-files.json", { kind: "mueller-new-files", exported, files: photos.filter((p) => p.fresh) });
save("batch.json", { side, exported, entries: batch });
console.log(`For the ${side}: ${answers.length} answers, ${notes.length} notes, ${approved.length} approvals, ${photos.length} photos, ${ready.length + read.reduce((n, x) => n + x.photos.length, 0)} names and dates (${read.length} answers to read first) written to ${out}`);
if (side === "website") console.log(`The local files still need ${files.length} answers. Only the computer with the files can do those.`);
