// Creates the tables. Safe to run again. Usage: node --env-file=.env.local scripts/setup-db.mjs
import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
const sql = neon(process.env.DATABASE_URL);
const text = readFileSync(new URL("../db/schema.sql", import.meta.url), "utf8").replace(/--.*$/gm, "");
for (const s of text.split(";").map((x) => x.trim()).filter(Boolean)) await sql.query(s);
console.log("Tables:", (await sql`select table_name from information_schema.tables where table_schema = 'public' order by 1`).map((r) => r.table_name).join(", "));
