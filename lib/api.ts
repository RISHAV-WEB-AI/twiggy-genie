import { NextResponse } from "next/server";
import { userFromRequest } from "./db";
import { userFromSession } from "./auth";

const STATUS_MAP: Record<string, number> = {
  NOT_FOUND: 404,
  EMPTY_CART: 400,
  INVALID_INPUT: 400,
  ALLERGEN: 409,
  DIET: 409,
  CLOSED: 409,
  OTHER_RESTAURANT: 409,
  CONFIRMATION_INVALID: 409,
  CONFIRMATION_EXPIRED: 409,
  NEEDS_EXTRA_CONFIRM: 409,
  TOO_LATE_TO_CANCEL: 409,
};

function requestOrigin(req: Request): string {
  const url = new URL(req.url);
  const proto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() || url.protocol.replace(":", "");
  const host = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim() || req.headers.get("host")?.trim() || url.host;
  return `${proto}://${host}`;
}

export async function authUser(req: Request, opts: { mutate?: boolean } = {}) {
  if (req.headers.has("authorization")) {
    const user = await userFromRequest(req);
    if (!user) return { error: NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 }) };
    return { user };
  }

  const user = await userFromSession();
  if (!user) return { error: NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 }) };

  if (opts.mutate) {
    const origin = req.headers.get("origin");
    if (!origin || origin !== requestOrigin(req)) {
      return { error: NextResponse.json({ error: "CSRF_FORBIDDEN" }, { status: 403 }) };
    }
  }
  return { user };
}

export function domainErrorResponse(err: unknown) {
  const code = err instanceof Error ? err.message : "";
  if (code && STATUS_MAP[code]) {
    return NextResponse.json({ error: code }, { status: STATUS_MAP[code] });
  }
  console.error("Unhandled API error:", err);
  return NextResponse.json({ error: "INTERNAL_ERROR" }, { status: 500 });
}

export async function readJsonBody(req: Request) {
  try {
    return { ok: true as const, data: await req.json() };
  } catch {
    return { ok: false as const, error: NextResponse.json({ error: "INVALID_INPUT", message: "Invalid JSON body" }, { status: 400 }) };
  }
}
