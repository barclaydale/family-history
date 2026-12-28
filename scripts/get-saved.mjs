// Reads what the family has saved and writes the three files README.md explains how to apply. Changes nothing.
// Usage: node --env-file=.env.local scripts/get-saved.mjs <folder>     (get .env.local with: npx vercel env pull .env.local)
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { neon } from "@neondatabase/serverless";
const out = process.argv[2];
if (!out) { console.error("Say which folder to write to, for example archive-log/saved"); process.exit(1); }
const FH = {}, load = (f) => new Function("window", readFileSync(new URL(`../public/data/${f}.js`, import.meta.url), "utf8"))({ FH });
["questions", "reviews", "photo-list"].forEach(load);
const rows = await neon(process.env.DATABASE_URL)`select kind, id, body, at from entries where body is not null order by at`;
const of = (k) => rows.filter((r) => r.kind === k), exported = new Date().toISOString();
const save = (name, data) => writeFileSync(join(out, name), JSON.stringify(data, null, 2));
mkdirSync(out, { recursive: true });

const saved = Object.fromEntries(of("answer").map((r) => [r.id, r.body]));
const answers = FH.questions.filter((q) => saved[q.id]).map((q) => ({ id: q.id, question: q.q, choice: saved[q.id].pick || null, answer: (saved[q.id].text || "").trim() }));
save("family-answers.json", { exported, answers });

const done = new Set(FH.reviewed.notes.map((n) => n.id)), notes = of("note").map((r) => r.body).filter((n) => !done.has(n.id));
const approved = of("approval").filter((r) => !(FH.reviewed.approved[r.id]?.when >= r.body.when)).map((r) => ({ page: r.id, when: r.body.when, print: r.body.print, withdrawn: !!r.body.off }));
save("family-review.json", { kind: "mueller-family-review", exported, notes, approved });

// The same shape as record() in public/js/photos.js.
const list = new Map(FH.photoList.map((r) => [String(r.n), r])), FIELDS = ["people", "places", "date", "desc", "tags", "check"];
const photos = of("photo").filter((r) => !(list.get(r.id)?.upd >= r.body.when)).map(({ id, body: d }) => {
  const r = { n: +id, ...d.rec, ...list.get(id) }, changes = {};
  FIELDS.forEach((k) => { if (k in d) changes[k] = { from: r[k], to: d[k] }; });
  return { n: r.n, name: r.name, folder: r.folder, was: r.was, wasFolder: r.wasFolder, changes, nobody: (d.tags || r.tags || []).includes("no-people"), unknown: !!d.unknown,
    note: [d.note, d.dateText && "Date, as typed: " + d.dateText].filter(Boolean).join("\n"), newName: d.newName || r.name, when: d.when };
});
save("photo-updates.json", { kind: "mueller-photo-updates", exported, photos });
console.log(`${answers.length} answers, ${notes.length} notes, ${approved.length} approvals, ${photos.length} photos written to ${out}`);
