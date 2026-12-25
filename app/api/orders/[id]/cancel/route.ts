import { NextResponse } from "next/server";
import { authUser, domainErrorResponse } from "../../../../../lib/api";
import * as s from "../../../../../lib/domain/service";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await authUser(req, { mutate: true });
  if (auth.error) return auth.error;
  const { id } = await ctx.params;
  if (!id.trim()) return NextResponse.json({ error: "INVALID_INPUT" }, { status: 400 });
  try {
    return NextResponse.json(await s.cancel(auth.user, id));
  } catch (e) {
    return domainErrorResponse(e);
  }
}
