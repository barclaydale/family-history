// What the family saves. GET ?since=<rev>: everything changed after that point. POST { items, import }: save.
import { sameSite, send, sql, who } from "./_lib.mjs";

const KINDS = ["note", "approval", "answer", "photo"], ID = /^[\w:.-]{1,100}$/, MAX_ITEMS = 200, MAX_BODY = 40000;

export function check(items) {
  if (!Array.isArray(items) || !items.length || items.length > MAX_ITEMS) return null;
  const last = new Map();
  for (const x of items) {
    if (!x || !KINDS.includes(x.kind) || typeof x.id !== "string" || !ID.test(x.id)) return null;
    const body = x.body ?? null;
    if (body !== null && (typeof body !== "object" || Array.isArray(body) || JSON.stringify(body).length > MAX_BODY)) return null;
    last.set(x.kind + " " + x.id, { kind: x.kind, id: x.id, body });
  }
  return [...last.values()];
}

export default async function handler(req, res) {
  try {
    const me = await who(req);
    if (!me) return send(res, 401, { error: "signed_out", clientId: process.env.GOOGLE_CLIENT_ID || null });
    if (req.method === "GET") {
      const since = Number(req.query?.since) || 0;
      const rows = await sql`select kind, id, body, rev::int from entries where rev > ${since} order by rev`;
      return send(res, 200, { me, rows });
    }
    if (req.method !== "POST") return send(res, 405, { error: "method" });
    if (!sameSite(req)) return send(res, 403, { error: "wrong_site" });
    const items = check(req.body?.items);
    if (!items) return send(res, 400, { error: "bad_items" });
    const json = JSON.stringify(items), list = sql`jsonb_to_recordset(${json}::jsonb) as x(kind text, id text, body jsonb)`;
    // One save at a time, so numbers become visible in order and no device can skip a change.
    await sql.transaction([
      sql`select pg_advisory_xact_lock(1842)`,
      sql`insert into history (kind, id, body, by_email) select kind, id, body, ${me} from ${list}`,
      req.body.import === true // answers left in one browser from before the database never replace what is already here
        ? sql`insert into entries (kind, id, body, by_email) select kind, id, body, ${me} from ${list} on conflict do nothing`
        : sql`insert into entries (kind, id, body, by_email) select kind, id, body, ${me} from ${list}
              on conflict (kind, id) do update set body = excluded.body, by_email = excluded.by_email, at = now(), rev = nextval('entries_rev')`,
    ]);
    return send(res, 200, { ok: true });
  } catch (e) {
    console.error("api/data", e);
    return send(res, 500, { error: "server" });
  }
}
