import type { PoolClient } from "pg";
import { pool } from "../db.ts";
import { blockedReason, isOpen, etaMinutes, total, cartHash, checkConfirmation, orderStatus } from "./rules.ts";

const fail = (code: string): never => { throw new Error(code); };

async function tx<T>(userId: string, fn: (c: PoolClient) => Promise<T>) {
  const c = await pool.connect();
  try {
    await c.query("begin");
    await c.query("select 1 from users where id=$1 for update", [userId]); // one write per user at a time
    const out = await fn(c);
    await c.query("commit");
    return out;
  } catch (e) { await c.query("rollback"); throw e; } finally { c.release(); }
}

async function lines(c: PoolClient | typeof pool, userId: string) {
  const { rows } = await c.query("select d.*, ci.qty from cart_items ci join dishes d on d.id=ci.dish_id where ci.user_id=$1 order by d.id", [userId]);
  return rows.map((r) => ({ dish: r, qty: r.qty as number }));
}
const restaurant = async (c: PoolClient | typeof pool, id: string) =>
  (await c.query("select * from restaurants where id=$1", [id])).rows[0] ?? fail("NOT_FOUND");

async function cartView(c: PoolClient | typeof pool, u: any) {
  const l = await lines(c, u.id);
  const r = l.length ? await restaurant(c, l[0].dish.restaurant_id) : null;
  return {
    restaurant: r?.name ?? null,
    items: l.map(({ dish, qty }) => ({ dish_id: dish.id, name: dish.name, qty, price: dish.price })),
    total: total(l),
    eta: r ? etaMinutes(Math.max(...l.map((x) => x.dish.prep_minutes)), r, u) : null,
  };
}

export async function search(u: any, f: any) {
  const rs = (await pool.query("select * from restaurants where city=$1 order by rating desc", [u.city])).rows;
  const ds = (await pool.query("select d.* from dishes d join restaurants r on r.id=d.restaurant_id where r.city=$1 order by d.rating desc", [u.city])).rows;
  const q = f.query?.toLowerCase();
  return rs.flatMap((r) => {
    if (f.cuisine && r.cuisine.toLowerCase() !== f.cuisine.toLowerCase()) return [];
    if (r.rating < (f.min_rating ?? 0)) return [];
    const rMatch = !q || r.name.toLowerCase().includes(q);
    const dishes = ds.filter((d) => d.restaurant_id === r.id && !blockedReason(d, u)
      && (!f.veg_only || d.veg_type === "veg") && d.price >= (f.min_price ?? 0) && d.price <= (f.max_price ?? Infinity)
      && d.spice_level >= (f.min_spice ?? 1) && d.spice_level <= (f.max_spice ?? 5)
      && (rMatch || d.name.toLowerCase().includes(q))
      && etaMinutes(d.prep_minutes, r, u) <= (f.max_eta ?? Infinity));
    if (!dishes.length) return [];
    return [{ id: r.id, name: r.name, cuisine: r.cuisine, rating: r.rating, open: isOpen(r),
      dishes: dishes.slice(0, 5).map((d) => ({ dish_id: d.id, name: d.name, price: d.price, spice: d.spice_level, eta: etaMinutes(d.prep_minutes, r, u) })) }];
  }).sort((a, b) => Number(b.open) - Number(a.open)).slice(0, 10);
}

export async function menu(u: any, id: string) {
  const r = await restaurant(pool, id);
  const { rows } = await pool.query("select * from dishes where restaurant_id=$1 order by id", [id]);
  return { id: r.id, name: r.name, open: isOpen(r), dishes: rows.map((d) => ({ dish_id: d.id, name: d.name, price: d.price, spice: d.spice_level, blocked_reason: blockedReason(d, u) })) };
}

export const viewCart = (u: any) => cartView(pool, u);

export const addToCart = (u: any, dishId: string, qty: number) => tx(u.id, async (c) => {
  if (qty === 0) await c.query("delete from cart_items where user_id=$1 and dish_id=$2", [u.id, dishId]);
  else {
    const d = (await c.query("select * from dishes where id=$1", [dishId])).rows[0] ?? fail("NOT_FOUND");
    const why = blockedReason(d, u);
    if (why) fail(why);
    if (!isOpen(await restaurant(c, d.restaurant_id))) fail("CLOSED");
    if ((await lines(c, u.id)).some((l) => l.dish.restaurant_id !== d.restaurant_id)) fail("OTHER_RESTAURANT");
    await c.query("insert into cart_items values($1,$2,$3) on conflict(user_id,dish_id) do update set qty=$3", [u.id, dishId, qty]);
  }
  return cartView(c, u);
});

async function validCart(c: PoolClient, u: any) {
  const l = await lines(c, u.id);
  if (!l.length) fail("EMPTY_CART");
  for (const x of l) { const why = blockedReason(x.dish, u); if (why) fail(why); }
  if (!isOpen(await restaurant(c, l[0].dish.restaurant_id))) fail("CLOSED");
  return l;
}

export const preview = (u: any) => tx(u.id, async (c) => {
  const l = await validCart(c, u);
  const expires = Date.now() + 5 * 60_000;
  const { rows } = await c.query("insert into confirmations(user_id,cart_hash,total,expires_at) values($1,$2,$3,$4) returning id",
    [u.id, cartHash(l, u.address), total(l), expires]);
  return { ...(await cartView(c, u)), confirmation_id: rows[0].id, address: u.address, expires_at: new Date(expires).toISOString(), needs_extra_confirm: total(l) > 2000 };
});

export const place = (u: any, id: string, confirmedTotal?: number) => tx(u.id, async (c) => {
  const l = await validCart(c, u);
  const row = (await c.query("select * from confirmations where id::text=$1", [id])).rows[0];
  const why = checkConfirmation(row && { userId: row.user_id, cartHash: row.cart_hash, total: row.total, expiresAt: Number(row.expires_at), usedAt: row.used_at },
    { userId: u.id, lines: l, address: u.address, time: Date.now(), confirmedTotal });
  if (why) fail(why);
  await c.query("update confirmations set used_at=$2 where id=$1", [row.id, Date.now()]);
  const o = await c.query("insert into orders(user_id,restaurant_id,items,total,address) values($1,$2,$3,$4,$5) returning id",
    [u.id, l[0].dish.restaurant_id, JSON.stringify(l.map((x) => ({ id: x.dish.id, name: x.dish.name, qty: x.qty, price: x.dish.price }))), total(l), u.address]);
  await c.query("delete from cart_items where user_id=$1", [u.id]);
  return { order_id: o.rows[0].id as string, status: "PLACED" };
});

async function orderView(c: PoolClient | typeof pool, u: any, id: string) {
  const o = (await c.query("select * from orders where id::text=$1 and user_id=$2", [id, u.id])).rows[0] ?? fail("NOT_FOUND");
  return { order_id: o.id as string, status: orderStatus(o), total: o.total as number };
}

export const track = (u: any, id: string) => orderView(pool, u, id);

export const cancel = (u: any, id: string) => tx(u.id, async (c) => {
  const { status } = await orderView(c, u, id);
  if (status !== "PLACED" && status !== "ACCEPTED") fail("TOO_LATE_TO_CANCEL");
  await c.query("update orders set cancelled_at=now() where id::text=$1 and user_id=$2", [id, u.id]);
  return { order_id: id, status: "CANCELLED" };
});

export async function listOrders(u: any) {
  const { rows } = await pool.query(
    "select id, restaurant_id, items, total, address, placed_at, cancelled_at from orders where user_id=$1 order by placed_at desc",
    [u.id]
  );
  return rows.map((o) => ({
    order_id: o.id as string,
    restaurant_id: o.restaurant_id as string,
    items: o.items,
    total: o.total as number,
    address: o.address as string,
    status: orderStatus(o),
    placed_at: o.placed_at instanceof Date ? o.placed_at.toISOString() : o.placed_at,
    cancelled_at: o.cancelled_at instanceof Date ? o.cancelled_at.toISOString() : o.cancelled_at,
  }));
}
