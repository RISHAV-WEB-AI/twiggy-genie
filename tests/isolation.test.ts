import { test, after } from "node:test";
import assert from "node:assert/strict";

const hasDb = Boolean(process.env.DATABASE_URL);

test("per-user isolation for cart, confirmations, and orders", { skip: !hasDb }, async () => {
  const { pool } = await import("../lib/db.ts");
  const s = await import("../lib/domain/service.ts");
  const ids: string[] = [];
  try {
    const center = (
      await pool.query("select avg(lat)::float8 lat, avg(lng)::float8 lng from restaurants where city=$1", ["Bengaluru"])
    ).rows[0];
    assert.ok(center && center.lat !== null, "Bengaluru restaurants must be seeded");

    const mkUser = async (label: string) =>
      (
        await pool.query(
          "insert into users(address, lat, lng, city, diet, allergens, budget) values($1,$2,$3,$4,$5,$6,$7) returning *",
          [`Isolation ${label}, Bengaluru`, center.lat, center.lng, "Bengaluru", "veg", [], 1000]
        )
      ).rows[0];

    const userA = await mkUser("A");
    ids.push(userA.id);
    const userB = await mkUser("B");
    ids.push(userB.id);

    // 1. Cart read/write isolation
    await s.addToCart(userA, "D0001", 1);
    const cartB = await s.viewCart(userB);
    assert.equal(cartB.items.length, 0);
    assert.equal(cartB.total, 0);

    await s.addToCart(userB, "D0001", 0);
    const cartAAfter = await s.viewCart(userA);
    assert.equal(cartAAfter.items.length, 1);
    assert.equal(cartAAfter.items[0].dish_id, "D0001");

    // 2. Confirmation isolation (give B the same dish so CONFIRMATION_INVALID is tested directly)
    const prevA = await s.preview(userA);
    await s.addToCart(userB, "D0001", 1);
    await assert.rejects(() => s.place(userB, prevA.confirmation_id), /CONFIRMATION_INVALID/);

    // 3. Order read/cancel isolation
    const placedA = await s.place(userA, prevA.confirmation_id);
    await assert.rejects(() => s.track(userB, placedA.order_id), /NOT_FOUND/);
    await assert.rejects(() => s.cancel(userB, placedA.order_id), /NOT_FOUND/);

    const trackedA = await s.track(userA, placedA.order_id);
    assert.equal(trackedA.status, "PLACED");
  } finally {
    if (ids.length) {
      await pool.query("delete from cart_items where user_id = any($1::uuid[])", [ids]);
      await pool.query("delete from confirmations where user_id = any($1::uuid[])", [ids]);
      await pool.query("delete from orders where user_id = any($1::uuid[])", [ids]);
      await pool.query("delete from sessions where user_id = any($1::uuid[])", [ids]);
      await pool.query("delete from users where id = any($1::uuid[])", [ids]);
    }
  }
});

after(async () => {
  if (hasDb) {
    const { pool } = await import("../lib/db.ts");
    await pool.end();
  }
});
