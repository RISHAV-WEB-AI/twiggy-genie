import { randomBytes } from "node:crypto";
import { z } from "zod";
import { pool, sha } from "../../../../lib/db";

const body = z.object({ diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]), allergens: z.array(z.string()), city: z.string(), budget: z.number().default(500) });

export async function POST(req: Request) {
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) return Response.json({ error: "INVALID_PROFILE" }, { status: 400 });
  const { diet, allergens, city, budget } = p.data;
  const at = (await pool.query("select avg(lat) lat, avg(lng) lng from restaurants where city=$1", [city])).rows[0];
  if (at.lat === null) return Response.json({ error: "UNKNOWN_CITY" }, { status: 400 });
  const token = randomBytes(32).toString("hex");
  await pool.query("insert into users(token_hash,address,lat,lng,city,diet,allergens,budget) values($1,$2,$3,$4,$5,$6,$7,$8)",
    [sha(token), `Test address, ${city}`, at.lat, at.lng, city, diet, allergens, budget]);
  return Response.json({ token });
}
