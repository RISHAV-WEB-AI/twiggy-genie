import { NextResponse } from "next/server";
import { authUser, domainErrorResponse, readJsonBody } from "../../../lib/api";
import { cartBodySchema } from "../../../lib/validation";
import * as s from "../../../lib/domain/service";

export async function GET(req: Request) {
  const auth = await authUser(req);
  if (auth.error) return auth.error;
  try {
    return NextResponse.json(await s.viewCart(auth.user));
  } catch (e) {
    return domainErrorResponse(e);
  }
}

export async function POST(req: Request) {
  const auth = await authUser(req, { mutate: true });
  if (auth.error) return auth.error;
  const body = await readJsonBody(req);
  if (!body.ok) return body.error;
  const parsed = cartBodySchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_INPUT", details: parsed.error.flatten().fieldErrors }, { status: 400 });
  }
  try {
    return NextResponse.json(await s.addToCart(auth.user, parsed.data.dish_id, parsed.data.qty));
  } catch (e) {
    return domainErrorResponse(e);
  }
}
