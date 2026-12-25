import { NextResponse } from "next/server";
import { authUser, domainErrorResponse } from "../../../../lib/api";
import * as s from "../../../../lib/domain/service";

export async function POST(req: Request) {
  const auth = await authUser(req, { mutate: true });
  if (auth.error) return auth.error;
  try {
    return NextResponse.json(await s.preview(auth.user));
  } catch (e) {
    return domainErrorResponse(e);
  }
}
