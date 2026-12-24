import { NextResponse } from "next/server";
import { z } from "zod";
import { pool } from "../../../../lib/db";
import { createSession, setSessionCookie, toProfileDTO, verifyPassword } from "../../../../lib/auth";

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(200),
});

export async function POST(req: Request) {
  const parsed = loginSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_INPUT" }, { status: 400 });
  }
  const { email, password } = parsed.data;
  const user = (
    await pool.query(
      "select id, email, password_hash, address, city, diet, allergens, budget, token_hash from users where email=$1",
      [email]
    )
  ).rows[0];
  if (!user || !user.password_hash || !verifyPassword(password, user.password_hash)) {
    return NextResponse.json({ error: "INVALID_CREDENTIALS" }, { status: 401 });
  }
  const token = await createSession(user.id);
  const res = NextResponse.json({ profile: toProfileDTO(user) });
  setSessionCookie(res, token);
  return res;
}
