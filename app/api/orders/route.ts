import { NextResponse } from "next/server";
import { authUser, domainErrorResponse, readJsonBody } from "../../../lib/api";
import { placeOrderBodySchema } from "../../../lib/validation";
import * as s from "../../../lib/domain/service";

export async function GET(req: Request) {
  const auth = await authUser(req);
  if (auth.error) return auth.error;
  try {
    const orders = await s.listOrders(auth.user);
    return NextResponse.json({ orders });
  } catch (e) {
    return domainErrorResponse(e);
  }
}

export async function POST(req: Request) {
  const auth = await authUser(req, { mutate: true });
  if (auth.error) return auth.error;
  const body = await readJsonBody(req);
  if (!body.ok) return body.error;
  const parsed = placeOrderBodySchema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: "INVALID_INPUT", details: parsed.error.flatten().fieldErrors }, { status: 400 });
  }
  try {
    const order = await s.place(auth.user, parsed.data.confirmation_id, parsed.data.confirmed_total);
    return NextResponse.json(order, { status: 201 });
  } catch (e) {
    return domainErrorResponse(e);
  }
}
