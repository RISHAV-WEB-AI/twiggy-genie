import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { pool, sha } from "../../../../lib/db";
import { userFromSession } from "../../../../lib/auth";

export async function POST() {
  const user = await userFromSession();
  if (!user) return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const token = randomBytes(32).toString("hex");
  await pool.query("update users set token_hash=$1 where id=$2", [sha(token), user.id]);
  return NextResponse.json({ token });
}
