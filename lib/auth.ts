import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { pool, sha } from "./db";
export { hashPassword, verifyPassword } from "./password";

export const SESSION_COOKIE = "twiggy_session";
const SESSION_DAYS = 7;

export const CITIES = ["Bengaluru", "Chennai", "Delhi", "Hyderabad", "Mumbai", "Pune"] as const;
export const DIETS = ["veg", "jain", "eggetarian", "nonveg"] as const;
export const ALLERGENS = ["dairy", "egg", "gluten", "peanut", "shellfish", "soy", "tree_nut"] as const;

export type ProfileDTO = {
  id: string;
  email: string;
  address: string;
  city: string;
  diet: (typeof DIETS)[number];
  allergens: string[];
  budget: number;
  has_mcp_token: boolean;
};

export function toProfileDTO(u: any): ProfileDTO {
  return {
    id: u.id,
    email: u.email,
    address: u.address ?? "",
    city: u.city ?? "Bengaluru",
    diet: u.diet ?? "veg",
    allergens: Array.isArray(u.allergens) ? u.allergens : [],
    budget: typeof u.budget === "number" ? u.budget : 500,
    has_mcp_token: Boolean(u.token_hash),
  };
}

export async function cityCenter(city: string): Promise<{ lat: number; lng: number } | null> {
  const row = (
    await pool.query("select avg(lat) as lat, avg(lng) as lng from restaurants where city=$1", [city])
  ).rows[0];
  if (!row || row.lat === null || row.lng === null) return null;
  return { lat: Number(row.lat), lng: Number(row.lng) };
}

export async function createSession(userId: string): Promise<string> {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await pool.query(
    "insert into sessions(token_hash, user_id, expires_at) values($1, $2, $3)",
    [sha(token), userId, expiresAt]
  );
  return token;
}

export async function deleteSession(rawToken: string | undefined): Promise<void> {
  if (!rawToken) return;
  await pool.query("delete from sessions where token_hash=$1", [sha(rawToken)]);
}

export async function userFromSession() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const row = (
    await pool.query(
      "select u.* from sessions s join users u on u.id = s.user_id where s.token_hash=$1 and s.expires_at > now()",
      [sha(token)]
    )
  ).rows[0];
  return row ?? null;
}

export async function rawSessionToken(): Promise<string | undefined> {
  const store = await cookies();
  return store.get(SESSION_COOKIE)?.value;
}

function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge,
  };
}

export function setSessionCookie(res: NextResponse, token: string) {
  res.cookies.set(SESSION_COOKIE, token, cookieOptions(SESSION_DAYS * 24 * 60 * 60));
}

export function clearSessionCookie(res: NextResponse) {
  res.cookies.set(SESSION_COOKIE, "", cookieOptions(0));
}
