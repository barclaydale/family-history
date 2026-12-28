// Shared by the API: who is signed in, and the database.
import { createHmac, timingSafeEqual } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { SignJWT, jwtVerify } from "jose";

export const sql = neon(process.env.DATABASE_URL);
const COOKIE = "fh_session", DAYS = 365;
const secret = () => {
  const s = process.env.SESSION_SECRET || "";
  if (s.length < 32) throw new Error("SESSION_SECRET is not set");
  return new TextEncoder().encode(s);
};

/* The family code, forgiving about capitals, spaces and dashes. */
const plain = (s) => String(s || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
const mark = (text) => createHmac("sha256", process.env.SESSION_SECRET || "").update(text).digest("hex");
export function codeOk(given) {
  const want = plain(process.env.FAMILY_CODE);
  return want.length > 0 && timingSafeEqual(Buffer.from(mark(plain(given))), Buffer.from(mark(want)));
}
/* Stands for the visitor's address without storing it. */
export const visitor = (req) => mark("visitor " + (req.headers["x-real-ip"] || req.socket?.remoteAddress || "")).slice(0, 24);

/* The cookie remembers which code it was made with, so changing the code signs every device out. */
export async function signedIn(req) {
  const m = /(?:^|;\s*)fh_session=([^;]+)/.exec(req.headers.cookie || "");
  if (!m || !process.env.FAMILY_CODE) return false;
  try {
    const { payload } = await jwtVerify(m[1], secret(), { algorithms: ["HS256"], audience: "family-history" });
    return payload.code === mark("code " + plain(process.env.FAMILY_CODE));
  } catch { return false; }
}
export async function startSession(res) {
  const t = await new SignJWT({ code: mark("code " + plain(process.env.FAMILY_CODE)) }).setProtectedHeader({ alg: "HS256" }).setAudience("family-history").setIssuedAt().setExpirationTime(DAYS + "d").sign(secret());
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
