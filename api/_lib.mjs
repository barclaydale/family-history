// Shared by the API: who is signed in, and the database.
import { neon } from "@neondatabase/serverless";
import { SignJWT, jwtVerify } from "jose";

export const sql = neon(process.env.DATABASE_URL);
const COOKIE = "fh_session", DAYS = 180;
const secret = () => {
  const s = process.env.SESSION_SECRET || "";
  if (s.length < 32) throw new Error("SESSION_SECRET is not set");
  return new TextEncoder().encode(s);
};

/* Checked on every request, so taking an address off the list signs that person out at once. */
export const allowed = (email) =>
  (process.env.ALLOWED_EMAILS || "").toLowerCase().split(/[\s,]+/).filter(Boolean).includes(String(email || "").toLowerCase());

export async function who(req) {
  const m = /(?:^|;\s*)fh_session=([^;]+)/.exec(req.headers.cookie || "");
  if (!m) return null;
  try {
    const { payload } = await jwtVerify(m[1], secret(), { algorithms: ["HS256"], audience: "family-history" });
    return allowed(payload.email) ? payload.email : null;
  } catch { return null; }
}
export async function startSession(res, email) {
  const t = await new SignJWT({ email }).setProtectedHeader({ alg: "HS256" }).setAudience("family-history").setIssuedAt().setExpirationTime(DAYS + "d").sign(secret());
  setCookie(res, t, DAYS * 86400);
}
export function setCookie(res, value, age) {
  res.setHeader("Set-Cookie", `${COOKIE}=${value}; Path=/; Max-Age=${age}; HttpOnly; SameSite=Lax; Secure`);
}
export function send(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "private, no-store");
  res.end(JSON.stringify(body));
}
/* Changes are only accepted from this site's own pages. */
export function sameSite(req) {
  try { return new URL(req.headers.origin).host === (req.headers["x-forwarded-host"] || req.headers.host); } catch { return false; }
}
