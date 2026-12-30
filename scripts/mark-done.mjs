// Records that the answers in a batch were applied, so they are not listed again for that side. The other side still gets them.
// Usage: node scripts/mark-done.mjs <folder>/batch.json [--except "photo 123" "answer some-id"]      Anything not applied goes after --except.
// An answer that was changed after the batch was read has a later time, so it is listed again.
import { readFileSync, writeFileSync } from "node:fs";
const { side, entries } = JSON.parse(readFileSync(process.argv[2], "utf8")), i = process.argv.indexOf("--except"), except = new Set(i < 0 ? [] : process.argv.slice(i + 1));
if (!["website", "files"].includes(side)) throw new Error("not a batch file");
for (const k of except) if (!(k in entries)) { console.error(`${k} is not in this batch. Nothing was marked.`); process.exit(1); }
const file = new URL(`../sync/${side}.json`, import.meta.url), done = JSON.parse(readFileSync(file, "utf8")), marked = Object.entries(entries).filter(([k]) => !except.has(k));
for (const [k, at] of marked) done[k] = side === "website" ? [...new Set([...(done[k] || []), at])] : done[k] > at ? done[k] : at;
const lines = Object.keys(done).sort().map((k) => `${JSON.stringify(k)}: ${JSON.stringify(done[k])}`);
writeFileSync(file, lines.length ? "{\n" + lines.join(",\n") + "\n}\n" : "{}\n");
console.log(`${marked.length} marked done for the ${side}, ${except.size} left waiting`);
