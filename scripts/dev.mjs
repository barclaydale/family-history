// Runs the site and its API on this computer: node --env-file=.env.local scripts/dev.mjs [port]
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../public", import.meta.url)), port = Number(process.argv[2]) || 3000;
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png", ".txt": "text/plain; charset=utf-8" };
const API = { "/api/data": (await import("../api/data.mjs")).default, "/api/session": (await import("../api/session.mjs")).default };
export const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (API[url.pathname]) {
    let raw = ""; for await (const c of req) raw += c;
    try { req.body = raw ? JSON.parse(raw) : undefined; } catch { res.statusCode = 400; return res.end(); }
    req.query = Object.fromEntries(url.searchParams);
    return API[url.pathname](req, res);
  }
  const file = normalize(join(root, decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname)));
  if (!file.startsWith(root)) { res.statusCode = 403; return res.end(); }
  try { const b = await readFile(file); res.setHeader("Content-Type", TYPES[extname(file)] || "application/octet-stream"); res.end(b); }
  catch { res.statusCode = 404; res.end("Not found"); }
}).listen(port, "127.0.0.1", () => console.log("http://localhost:" + port));
