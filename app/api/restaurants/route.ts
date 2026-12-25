import { NextResponse } from "next/server";
import { authUser, domainErrorResponse } from "../../../lib/api";
import { parseSearchParams } from "../../../lib/validation";
import * as s from "../../../lib/domain/service";

export async function GET(req: Request) {
  const auth = await authUser(req);
  if (auth.error) return auth.error;
  const parsed = parseSearchParams(new URL(req.url).searchParams);
  if (!parsed.success && "details" in parsed) {
    return NextResponse.json({ error: "INVALID_INPUT", details: parsed.details }, { status: 400 });
  }
  try {
    const restaurants = await s.search(auth.user, parsed.data);
    return NextResponse.json({ restaurants });
  } catch (e) {
    return domainErrorResponse(e);
  }
}
