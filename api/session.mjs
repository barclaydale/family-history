// POST { credential }: sign in with a Google ID token. DELETE: sign out.
import { createRemoteJWKSet, jwtVerify } from "jose";
import { allowed, sameSite, send, setCookie, startSession } from "./_lib.mjs";

const GOOGLE = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));

export default async function handler(req, res) {
  if (!sameSite(req)) return send(res, 403, { error: "wrong_site" });
  if (req.method === "DELETE") { setCookie(res, "", 0); return send(res, 200, { ok: true }); }
  if (req.method !== "POST") return send(res, 405, { error: "method" });
  if (!process.env.GOOGLE_CLIENT_ID) return send(res, 503, { error: "not_set_up" });
  let p;
  try {
    ({ payload: p } = await jwtVerify(String(req.body?.credential || ""), GOOGLE, {
      audience: process.env.GOOGLE_CLIENT_ID, issuer: ["https://accounts.google.com", "accounts.google.com"], algorithms: ["RS256"] }));
  } catch { return send(res, 401, { error: "bad_sign_in" }); }
  if (p.email_verified !== true || !allowed(p.email)) return send(res, 403, { error: "not_on_list", email: p.email });
  await startSession(res, String(p.email).toLowerCase());
  return send(res, 200, { me: p.email });
}
