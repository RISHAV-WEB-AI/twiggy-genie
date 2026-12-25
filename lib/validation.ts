import { z } from "zod";

function parseStrictNumber(raw: string | null, opts: { int?: boolean; min?: number; max?: number } = {}) {
  if (raw === null) return { ok: true as const, value: undefined };
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false as const };
  const n = Number(trimmed);
  if (!Number.isFinite(n)) return { ok: false as const };
  if (opts.int && !Number.isInteger(n)) return { ok: false as const };
  if (opts.min !== undefined && n < opts.min) return { ok: false as const };
  if (opts.max !== undefined && n > opts.max) return { ok: false as const };
  return { ok: true as const, value: n };
}

function parseStrictBoolean(raw: string | null) {
  if (raw === null) return { ok: true as const, value: undefined };
  const v = raw.trim().toLowerCase();
  if (v === "true" || v === "1") return { ok: true as const, value: true };
  if (v === "false" || v === "0") return { ok: true as const, value: false };
  return { ok: false as const };
}

export const searchFiltersSchema = z.object({
  cuisine: z.string().trim().min(1).max(100).optional(),
  query: z.string().trim().min(1).max(100).optional(),
  veg_only: z.boolean().optional(),
  min_price: z.number().min(0).max(100000).optional(),
  max_price: z.number().min(0).max(100000).optional(),
  min_rating: z.number().min(0).max(5).optional(),
  max_eta: z.number().min(0).max(600).optional(),
  min_spice: z.number().int().min(1).max(5).optional(),
  max_spice: z.number().int().min(1).max(5).optional(),
}).refine((f) => f.min_price === undefined || f.max_price === undefined || f.min_price <= f.max_price, {
  message: "min_price cannot exceed max_price",
  path: ["min_price"],
}).refine((f) => f.min_spice === undefined || f.max_spice === undefined || f.min_spice <= f.max_spice, {
  message: "min_spice cannot exceed max_spice",
  path: ["min_spice"],
});

export type SearchFilters = z.infer<typeof searchFiltersSchema>;

export function parseSearchParams(sp: URLSearchParams):
  | { success: true; data: SearchFilters }
  | { success: false; details: Record<string, string[]> } {
  const details: Record<string, string[]> = {};
  const raw: Record<string, unknown> = {};

  const cuisine = sp.get("cuisine");
  if (cuisine !== null) raw.cuisine = cuisine;
  const query = sp.get("query");
  if (query !== null) raw.query = query;

  const vegRaw = sp.get("veg_only") ?? sp.get("veg");
  const vegParsed = parseStrictBoolean(vegRaw);
  if (!vegParsed.ok) details.veg_only = ["Must be true, false, 1, or 0"];
  else if (vegParsed.value !== undefined) raw.veg_only = vegParsed.value;

  const numSpecs: Array<[string, { int?: boolean; min?: number; max?: number }]> = [
    ["min_price", { min: 0, max: 100000 }],
    ["max_price", { min: 0, max: 100000 }],
    ["min_rating", { min: 0, max: 5 }],
    ["max_eta", { min: 0, max: 600 }],
    ["min_spice", { int: true, min: 1, max: 5 }],
    ["max_spice", { int: true, min: 1, max: 5 }],
  ];
  for (const [key, opts] of numSpecs) {
    const parsed = parseStrictNumber(sp.get(key), opts);
    if (!parsed.ok) details[key] = ["Must be a valid number in range"];
    else if (parsed.value !== undefined) raw[key] = parsed.value;
  }

  if (Object.keys(details).length) return { success: false, details };
  const result = searchFiltersSchema.safeParse(raw);
  if (!result.success) {
    return { success: false, details: result.error.flatten().fieldErrors as Record<string, string[]> };
  }
  return { success: true, data: result.data };
}

export const cartBodySchema = z.object({
  dish_id: z.string().trim().min(1).max(64),
  qty: z.number().int().min(0).max(50).default(1),
});

export const placeOrderBodySchema = z.object({
  confirmation_id: z.string().trim().min(1).max(128),
  confirmed_total: z.number().finite().positive().optional(),
});
