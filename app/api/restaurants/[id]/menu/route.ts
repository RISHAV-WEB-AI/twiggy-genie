import { NextResponse } from "next/server";
import { authUser, domainErrorResponse } from "../../../../../lib/api";
import * as s from "../../../../../lib/domain/service";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await authUser(req);
  if (auth.error) return auth.error;
  const { id } = await ctx.params;
  if (!id.trim()) return NextResponse.json({ error: "INVALID_INPUT" }, { status: 400 });
  try {
    return NextResponse.json(await s.menu(auth.user, id));
  } catch (e) {
    return domainErrorResponse(e);
  }
}
