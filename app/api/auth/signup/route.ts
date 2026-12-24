import { NextResponse } from "next/server";
import { z } from "zod";
import { pool } from "../../../../lib/db";
import {
  ALLERGENS,
  CITIES,
  DIETS,
  cityCenter,
  createSession,
  hashPassword,
  setSessionCookie,
  toProfileDTO,
} from "../../../../lib/auth";

const signupSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(8).max(200),
  address: z.string().trim().max(300).default(""),
  city: z.enum(CITIES).default("Bengaluru"),
  diet: z.enum(DIETS).default("veg"),
  allergens: z.array(z.enum(ALLERGENS)).default([]),
  budget: z.number().int().min(100).max(50000).default(500),
});

export async function POST(req: Request) {
  const parsed = signupSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_INPUT", details: parsed.error.flatten().fieldErrors }, { status: 400 });
  }
  const { email, password, address, city, diet, allergens, budget } = parsed.data;
  const center = await cityCenter(city);
  if (!center) {
    return NextResponse.json({ error: "UNKNOWN_CITY" }, { status: 400 });
  }
  const passwordHash = hashPassword(password);
  try {
    const { rows } = await pool.query(
      `insert into users(email, password_hash, address, lat, lng, city, diet, allergens, budget)
       values($1, $2, $3, $4, $5, $6, $7, $8, $9)
       returning id, email, address, city, diet, allergens, budget, token_hash`,
      [email, passwordHash, address || `${city} centre`, center.lat, center.lng, city, diet, allergens, budget]
    );
    const user = rows[0];
    const token = await createSession(user.id);
    const res = NextResponse.json({ profile: toProfileDTO(user) }, { status: 201 });
    setSessionCookie(res, token);
    return res;
  } catch (e: any) {
    if (e?.code === "23505") {
      return NextResponse.json({ error: "EMAIL_EXISTS" }, { status: 409 });
    }
    throw e;
  }
}
