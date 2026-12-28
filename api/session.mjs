// POST { code }: sign this device in with the family code. DELETE: sign out.
import { codeOk, sameSite, send, setCookie, sql, startSession, visitor } from "./_lib.mjs";

const PER_VISITOR = 10, EVERYONE = 300; // wrong codes allowed in 15 minutes and in an hour, so nobody can guess their way in

export default async function handler(req, res) {
  try {
    if (!sameSite(req)) return send(res, 403, { error: "wrong_site" });
    if (req.method === "DELETE") { setCookie(res, "", 0); return send(res, 200, { ok: true }); }
    if (req.method !== "POST") return send(res, 405, { error: "method" });
    if (!process.env.FAMILY_CODE) return send(res, 503, { error: "not_set_up" });
    const from = visitor(req);
    const [n] = await sql`select count(*) filter (where visitor = ${from} and at > now() - interval '15 minutes')::int as mine, count(*)::int as everyone
      from wrong_codes where at > now() - interval '1 hour'`;
    if (n.mine >= PER_VISITOR || n.everyone >= EVERYONE) return send(res, 429, { error: "too_many" });
    if (!codeOk(req.body?.code)) {
      await sql.transaction([sql`delete from wrong_codes where at < now() - interval '1 day'`, sql`insert into wrong_codes (visitor) values (${from})`]);
      return send(res, 401, { error: "wrong_code" });
    }
    await startSession(res);
    return send(res, 200, { ok: true });
  } catch (e) {
    console.error("api/session", e);
    return send(res, 500, { error: "server" });
  }
}
