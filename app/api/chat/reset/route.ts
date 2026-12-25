import { NextResponse } from "next/server";
import { authUser } from "../../../../lib/api";
import { clearChatData } from "../../../../lib/genie-agent";

export async function POST(req: Request) {
  const auth = await authUser(req, { mutate: true });
  if (auth.error) return auth.error;
  await clearChatData(auth.user.id);
  return NextResponse.json({ ok: true });
}
