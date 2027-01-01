// After catalog answers have been applied to the archive, moves those questions to "Already settled" on the page that asked them.
// Usage: node scripts/settle-checks.mjs archive-log/saved/catalog-answers.json      Only questions in its `photos` list are moved.
import { readFileSync, writeFileSync } from "node:fs";
const file = new URL("../public/data/checks.js", import.meta.url), text = readFileSync(file, "utf8"), FH = {};
new Function("window", text)({ FH });
const said = new Map(JSON.parse(readFileSync(process.argv[2], "utf8")).photos.filter((p) => p.check).map((p) => [p.check, p.answer]));
const moved = FH.checks.filter((q) => said.has(q.id));
const lines = (list) => list.map((x) => JSON.stringify(x) + ",\n").join("");
const settled = moved.map((q) => ({ id: q.id, q: q.q, answer: said.get(q.id), files: q.files.map((f) => f.n), con: q.con }));
writeFileSync(file, text.slice(0, text.indexOf("window.FH.checks = [\n")) + "window.FH.checks = [\n" + lines(FH.checks.filter((q) => !said.has(q.id))) + "];\nwindow.FH.checked = [\n" + lines([...FH.checked, ...settled]) + "];\n");
// The full question is kept, so the computer with the files can still apply the answer later.
const kept = new URL("../sync/settled-questions.json", import.meta.url), before = JSON.parse(readFileSync(kept, "utf8"));
writeFileSync(kept, "[\n" + [...before.filter((q) => !said.has(q.id)), ...moved].map((q) => JSON.stringify(q)).join(",\n") + "\n]\n");
console.log(`${moved.length} moved to settled, ${FH.checks.length - moved.length} still open`);
