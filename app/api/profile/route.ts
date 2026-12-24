import { NextResponse } from "next/server";
import { z } from "zod";
import { pool } from "../../../lib/db";
import { ALLERGENS, CITIES, DIETS, cityCenter, toProfileDTO, userFromSession } from "../../../lib/auth";

const profileSchema = z.object({
  address: z.string().trim().min(1).max(300),
  city: z.enum(CITIES),
  diet: z.enum(DIETS),
  allergens: z.array(z.enum(ALLERGENS)).default([]),
  budget: z.number().int().min(100).max(50000),
});

export async function GET() {
  const user = await userFromSession();
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  return NextResponse.json({ profile: toProfileDTO(user) });
}

export async function PUT(req: Request) {
  const user = await userFromSession();
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const parsed = profileSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_INPUT", details: parsed.error.flatten().fieldErrors }, { status: 400 });
  }
  const { address, city, diet, allergens, budget } = parsed.data;
  const center = await cityCenter(city);
  if (!center) return NextResponse.json({ error: "UNKNOWN_CITY" }, { status: 400 });
  const { rows } = await pool.query(
    `update users
     set address=$1, city=$2, lat=$3, lng=$4, diet=$5, allergens=$6, budget=$7
     where id=$8
     returning id, email, address, city, diet, allergens, budget, token_hash`,
    [address, city, center.lat, center.lng, diet, allergens, budget, user.id]
  );
  return NextResponse.json({ profile: toProfileDTO(rows[0]) });
}
