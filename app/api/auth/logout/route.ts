import { NextResponse } from "next/server";
import { clearSessionCookie, deleteSession, rawSessionToken } from "../../../../lib/auth";

export async function POST() {
  const token = await rawSessionToken();
  await deleteSession(token);
  const res = NextResponse.json({ ok: true });
  clearSessionCookie(res);
  return res;
}
