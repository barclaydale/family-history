// Writes public/data/progress.js: every question and file that has been finished, and the day it was. Run it before each push that changes public/data.
// Usage: node scripts/progress.mjs
// The days come from the Git history of the data files, so nothing has to be written down by hand and a missed run catches up by itself.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("..", import.meta.url)), read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const git = (...a) => execFileSync("git", a, { cwd: root, encoding: "utf8", maxBuffer: 1 << 30, stdio: ["ignore", "pipe", "pipe"] });
const run = (FH, ...texts) => { const window = { FH }, document = { addEventListener() {} }; texts.forEach((t) => new Function("window", "document", t)(window, document)); return FH; };
const day = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`, today = day(new Date());
if (git("rev-parse", "--is-shallow-repository").trim() === "true") throw new Error("this clone has no history. Run: git fetch --unshallow");

/* Every version of a data file, oldest first, ending with the one on disk now. */
function* versions(...files) {
  const paths = files.map((f) => `public/data/${f}.js`);
  for (const line of git("log", "--reverse", "--format=%H %ad", "--date=format:%Y-%m-%d", "--", ...paths).trim().split("\n")) {
    const [c, d] = line.split(" ");
    let texts; try { texts = paths.map((p) => git("show", `${c}:${p}`)); } catch { continue; } // one of them did not exist yet
    yield [d, texts];
  }
  yield [today, paths.map(read)];
}

// Taken off the list, but the family's answer was "Not sure", so they do not count as finished.
const UNSURE = ["ed-sr-layton", "polio-leinss-home"];
const items = [], add = (k, id, d, t, a) => items.push({ k, id, d, t, ...(a && { a }) });

// Contradictions: moved to `answered`, or answered by the family and then taken off. One that only left the list is not counted.
{
  const seen = new Map(), asked = new Map(), left = new Map(); let now;
  for (const [d, t] of versions("questions")) {
    now = run({}, ...t);
    for (const q of now.answered || []) if (!seen.has(q.id)) seen.set(q.id, d);
    const open = new Set(now.questions.map((q) => q.id));
    for (const id of asked.keys()) if (open.has(id)) left.delete(id); else if (!left.has(id)) left.set(id, d);
    for (const q of now.questions) asked.set(q.id, q.q);
  }
  for (const q of now.answered) add("contradictions", q.id, seen.get(q.id), q.q, q.answer);
  const said = JSON.parse(read("sync/files.json")), site = JSON.parse(read("sync/website.json")), listed = new Set(now.answered.map((q) => q.id));
  for (const id of left.keys()) {
    const at = said["answer " + id] || (site["answer " + id] || []).at(-1);
    if (at && !listed.has(id) && !UNSURE.includes(id)) add("contradictions", id, day(new Date(at)), asked.get(id));
  }
}
// Names and dates: moved to `checked`. The ones with `con` were asked on Contradictions.
{
  const seen = new Map(); let now;
  for (const [d, t] of versions("checks")) { now = run({}, ...t); for (const q of now.checked) if (!seen.has(q.id)) seen.set(q.id, d); }
  for (const q of now.checked) add(q.con ? "contradictions" : "checks", q.id, seen.get(q.id), q.q, q.answer);
}
// Add context: files that were on the list and have left it.
{
  const last = new Map(), left = new Map();
  for (const [d, t] of versions("photo-list")) {
    const list = new Map(run({}, ...t).photoList.map((r) => [r.n, r]));
    for (const n of last.keys()) if (list.has(n)) left.delete(n); else if (!left.has(n)) left.set(n, d);
    for (const [n, r] of list) last.set(n, r.desc || r.name);
  }
  for (const [n, d] of left) add("photos", n, d, last.get(n));
}
items.sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : a.k < b.k ? -1 : a.k > b.k ? 1 : 0));

// Statements with two or more sources, at the end of each day, all counted by today's rules.
const days = new Map(), core = read("public/js/core.js"), rules = read("public/js/evidence.js"), { retellings } = run({}, read("public/data/evidence.js"));
for (const [d, t] of versions("evidence", "people", "places", "stories", "photos")) {
  const FH = run({}, ...t); FH.retellings = retellings;
  try { run(FH, core, rules); } catch { continue; }
  const all = new Set([...FH.people.flatMap((p) => FH.personClaims(p.id)), ...FH.stories.flatMap((s) => FH.storyClaims(s.id)), ...FH.presence, ...FH.photos.map((p) => FH.evidence.photos[p.id] || {})]);
  days.set(d, [[...all].filter((c) => ["high", "moderate"].includes(FH.level(c.src))).length, all.size]);
}
const proof = [...days].map(([d, [n, of]]) => ({ d, n, of })).filter((x, i, all) => !i || x.n !== all[i - 1].n || x.of !== all[i - 1].of);

writeFileSync(new URL("../public/data/progress.js", import.meta.url), `/* What has been finished, and when. Made by scripts/progress.mjs from the Git history. Do not edit by hand.
   items: k is the task, d the day, t the question or file, a the answer. proof: statements with two or more sources (n) out of all (of), on each day it changed. */
window.FH = window.FH || {};
window.FH.progress = {
items: [
${items.map((x) => JSON.stringify(x)).join(",\n")}
],
proof: [
${proof.map((x) => JSON.stringify(x)).join(",\n")}
]};
`);
const n = (k) => items.filter((x) => x.k === k).length;
console.log(`Finished so far: ${n("contradictions")} contradictions, ${n("checks")} names and dates, ${n("photos")} files. ${proof.at(-1).n} of ${proof.at(-1).of} statements have two or more sources.`);
