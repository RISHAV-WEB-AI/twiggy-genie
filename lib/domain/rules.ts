import { createHash } from "node:crypto";

export type Diet = "veg" | "jain" | "eggetarian" | "nonveg";
export type Dish = { id: string; veg_type: "veg" | "egg" | "nonveg"; jain_friendly: boolean; allergens: string[]; price: number };
export type Line = { dish: Dish; qty: number };
export type Confirmation = { userId: string; cartHash: string; total: number; expiresAt: number; usedAt: number | null };

export function blockedReason(d: Dish, p: { diet: Diet; allergens: string[] }) {
  if (d.allergens.some((a) => p.allergens.includes(a))) return "ALLERGEN";
  if (p.diet === "veg" && d.veg_type !== "veg") return "DIET";
  if (p.diet === "jain" && !(d.veg_type === "veg" && d.jain_friendly)) return "DIET";
  if (p.diet === "eggetarian" && d.veg_type === "nonveg") return "DIET";
  return null;
}

// openHours looks like "10:00-23:00" or "18:00-02:00", in IST
export function isOpen(r: { is_open: boolean; open_hours: string }, now = new Date()) {
  if (!r.is_open) return false;
  const t = (now.getUTCHours() * 60 + now.getUTCMinutes() + 330) % 1440;
  const [start, end] = r.open_hours.split("-").map((s) => {
    const [h, m] = s.split(":").map(Number);
    return h * 60 + m;
  });
  return start < end ? t >= start && t < end : t >= start || t < end;
}

export function etaMinutes(prep: number, a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = (x: number) => (x * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  const km = 12742 * Math.asin(Math.sqrt(h));
  return Math.ceil(prep + (km / 25) * 60);
}

export const total = (lines: Line[]) => lines.reduce((s, l) => s + l.dish.price * l.qty, 0);

export function cartHash(lines: Line[], address: string) {
  const items = lines.map((l) => [l.dish.id, l.qty, l.dish.price]).sort();
  return createHash("sha256").update(JSON.stringify([items, address])).digest("hex");
}

export function checkConfirmation(
  c: Confirmation | undefined,
  now: { userId: string; lines: Line[]; address: string; time: number; confirmedTotal?: number },
) {
  if (!c || c.userId !== now.userId || c.usedAt !== null || !now.lines.length) return "CONFIRMATION_INVALID";
  if (now.time >= c.expiresAt) return "CONFIRMATION_EXPIRED";
  if (c.cartHash !== cartHash(now.lines, now.address) || c.total !== total(now.lines)) return "CONFIRMATION_INVALID";
  if (c.total > 2000 && now.confirmedTotal !== c.total) return "NEEDS_EXTRA_CONFIRM";
  return null;
}

// Genie only: a preview from an earlier turn plus a plain yes
export function userSaidYes(message: string, previewShownEarlier: boolean) {
  return previewShownEarlier && /^\s*(?:yes(?:,?\s*(?:place\s+it|place\s+(?:the\s+)?order|confirm|please))?|yeah|yep|haan(?:\s*(?:confirm|place\s+it|place\s+(?:the\s+)?order|please))?|confirm(?:\s+(?:the\s+)?order)?|place\s+(?:the\s+)?order|place\s+it)(?:\s+please)?[\s.!]*$/i.test(message);
}

export function extractMaxTotal(message: string): number | null {
  const patterns = [
    /(?:under|below|max(?:imum)?|within|up\s*to|upto|less\s+than|no\s+more\s+than|at\s+most|budget(?:\s+(?:is|of))?|<=)\s*(?:₹|rs\.?|inr)?\s*(\d{2,6})(?!\s*(?:min(?:ute)?s?|hrs?|hours?|secs?|seconds?|items?|dish(?:es)?|plates?|bowls?|qty|quantity|people|persons?|pax|kms?|kilometers?|m\b|x\b|orders?|times?|%))/gi,
    /(\d{2,6})\s*(?:rupees?|rs\.?|inr)\s*(?:max|or\s+less|limit)\b/gi,
  ];
  let found: number | null = null;
  for (const re of patterns) {
    let m: RegExpExecArray | null;
    while ((m = re.exec(message)) !== null) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n >= 10) found = n;
    }
  }
  return found;
}

export function orderStatus(o: { placed_at: Date; cancelled_at: Date | null }, now = Date.now()) {
  if (o.cancelled_at) return "CANCELLED";
  const min = (now - o.placed_at.getTime()) / 60000;
  return min < 1 ? "PLACED" : min < 3 ? "ACCEPTED" : min < 8 ? "PREPARING" : min < 15 ? "OUT_FOR_DELIVERY" : "DELIVERED";
}

export function extractMaxEta(message: string): number | null {
  const re = /(?:in|within|under|below|less\s+than|max(?:imum)?|at\s+most|no\s+more\s+than|arrives?\s+in|<=)\s*(\d{1,3})\s*(min(?:ute)?s?|hrs?|hours?)\b/gi;
  let found: number | null = null;
  let m: RegExpExecArray | null;
  while ((m = re.exec(message)) !== null) {
    const n = Number(m[1]);
    if (!Number.isFinite(n) || n <= 0) continue;
    found = /^hr|^hour/i.test(m[2]) ? n * 60 : n;
  }
  return found;
}
