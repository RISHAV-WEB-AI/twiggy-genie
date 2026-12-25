import { test, after } from "node:test";
import assert from "node:assert/strict";
import { etaMinutes, isOpen } from "../lib/domain/rules.ts";
import { parseSearchParams } from "../lib/validation.ts";

test("ETA calculation uses prep_minutes + haversine at 25 km/h rounded up", () => {
  const same = { lat: 12.9716, lng: 77.5946 };
  assert.equal(etaMinutes(15, same, same), 15);
  // ~11.1 km north => ~26.7 min travel => 10 + 26.7 => 37
  const north = { lat: 13.0716, lng: 77.5946 };
  const eta = etaMinutes(10, same, north);
  assert.ok(eta >= 36 && eta <= 38, `expected ~37, got ${eta}`);
});

test("isOpen respects is_open=false and IST hours", () => {
  assert.equal(isOpen({ is_open: false, open_hours: "00:00-24:00" }, new Date("2026-12-25T06:00:00Z")), false);
  // 10:00 IST = 04:30 UTC; 23:00 IST = 17:30 UTC
  assert.equal(isOpen({ is_open: true, open_hours: "10:00-23:00" }, new Date("2026-12-25T04:30:00Z")), true);
  assert.equal(isOpen({ is_open: true, open_hours: "10:00-23:00" }, new Date("2026-12-25T17:30:00Z")), false);
  assert.equal(isOpen({ is_open: true, open_hours: "00:00-24:00" }, new Date("2026-12-25T18:29:00Z")), true);
});

test("parseSearchParams validates query params strictly", () => {
  const ok = parseSearchParams(new URLSearchParams("cuisine=South+Indian&veg=true&min_price=100&max_price=400&min_rating=4&max_eta=30"));
  assert.equal(ok.success, true);
  if (ok.success) {
    assert.deepEqual(ok.data, {
      cuisine: "South Indian",
      veg_only: true,
      min_price: 100,
      max_price: 400,
      min_rating: 4,
      max_eta: 30,
    });
  }

  for (const bad of [
    "max_price=abc",
    "min_price=",
    "min_rating=6",
    "veg=maybe",
    "min_price=500&max_price=100",
    "min_spice=2.5",
  ]) {
    const res = parseSearchParams(new URLSearchParams(bad));
    assert.equal(res.success, false, `expected failure for ${bad}`);
  }
});

const hasDb = Boolean(process.env.DATABASE_URL);

test("M2 filters, closed rules, listOrders, and cancel limits (24/7 fixtures)", { skip: !hasDb }, async () => {
  const { pool } = await import("../lib/db.ts");
  const s = await import("../lib/domain/service.ts");

  const stamp = Date.now();
  const city = `TestCity_${stamp}`;
  const rOpen = `TR_OPEN_${stamp}`;
  const rFar = `TR_FAR_${stamp}`;
  const rClosed = `TR_CLOSED_${stamp}`;
  const dIds = [`TD_VEG_LO_${stamp}`, `TD_VEG_HI_${stamp}`, `TD_NONVEG_${stamp}`, `TD_FAR_${stamp}`, `TD_CLOSED_${stamp}`];
  const rIds = [rOpen, rFar, rClosed];
  const uIds: string[] = [];

  try {
    // 00:00-24:00 ensures test passes at any time of day/night
    await pool.query(
      "insert into restaurants(id,name,city,cuisine,lat,lng,rating,open_hours,is_open,price_band) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",
      [rOpen, "Test Open Kitchen", city, "South Indian", 12.9716, 77.5946, 4.5, "00:00-24:00", true, 2]
    );
    await pool.query(
      "insert into restaurants(id,name,city,cuisine,lat,lng,rating,open_hours,is_open,price_band) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",
      [rFar, "Test Far Kitchen", city, "North Indian", 13.15, 77.5946, 3.2, "00:00-24:00", true, 2]
    );
    await pool.query(
      "insert into restaurants(id,name,city,cuisine,lat,lng,rating,open_hours,is_open,price_band) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",
      [rClosed, "Test Closed Kitchen", city, "South Indian", 12.9716, 77.5946, 4.8, "00:00-24:00", false, 2]
    );

    const dishRows = [
      [dIds[0], rOpen, "Test Idli", "veg", true, 2, [], 150, 10, 4.4],
      [dIds[1], rOpen, "Test Feast", "veg", false, 3, [], 600, 15, 4.6],
      [dIds[2], rOpen, "Test Chicken", "nonveg", false, 4, [], 350, 12, 4.2],
      [dIds[3], rFar, "Test Far Curry", "veg", false, 3, [], 250, 20, 3.8],
      [dIds[4], rClosed, "Test Closed Dosa", "veg", true, 2, [], 200, 10, 4.5],
    ];
    for (const row of dishRows) {
      await pool.query(
        "insert into dishes(id,restaurant_id,name,veg_type,jain_friendly,spice_level,allergens,price,prep_minutes,rating) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",
        row
      );
    }

    const user = (
      await pool.query(
        "insert into users(address,lat,lng,city,diet,allergens,budget) values($1,$2,$3,$4,$5,$6,$7) returning *",
        ["Fixture Address", 12.9716, 77.5946, city, "nonveg", [], 2000]
      )
    ).rows[0];
    uIds.push(user.id);

    // Search filters
    const byCuisine = await s.search(user, { cuisine: "North Indian" });
    assert.deepEqual(byCuisine.map((r) => r.id), [rFar]);

    const byPrice = await s.search(user, { min_price: 200, max_price: 400, veg_only: true });
    assert.deepEqual(byPrice.map((r) => [r.id, r.open]), [[rFar, true], [rClosed, false]]);

    const byRatingAndEta = await s.search(user, { min_rating: 4.0, max_eta: 20, veg_only: true });
    assert.deepEqual(byRatingAndEta.map((r) => [r.id, r.open]), [[rOpen, true], [rClosed, false]]);
    assert.equal(byRatingAndEta[0].dishes.length, 2);
    assert.equal(byRatingAndEta[0].dishes[0].eta, 15); // 0 km distance => prep_minutes

    // Closed restaurant rejected regardless of time of day
    await assert.rejects(() => s.addToCart(user, dIds[4], 1), /CLOSED/);

    // Place order #1 -> cancel while PLACED (allowed)
    await s.addToCart(user, dIds[0], 1);
    const p1 = await s.preview(user);
    const o1 = await s.place(user, p1.confirmation_id);
    const c1 = await s.cancel(user, o1.order_id);
    assert.equal(c1.status, "CANCELLED");

    // Place order #2 -> backdate 2 min (ACCEPTED) -> cancel allowed
    await s.addToCart(user, dIds[0], 1);
    const p2 = await s.preview(user);
    const o2 = await s.place(user, p2.confirmation_id);
    await pool.query("update orders set placed_at = now() - interval '2 minutes' where id = $1", [o2.order_id]);
    assert.equal((await s.track(user, o2.order_id)).status, "ACCEPTED");
    assert.equal((await s.cancel(user, o2.order_id)).status, "CANCELLED");

    // Place order #3 -> backdate 4 min (PREPARING) -> cancel blocked
    await s.addToCart(user, dIds[0], 1);
    const p3 = await s.preview(user);
    const o3 = await s.place(user, p3.confirmation_id);
    await pool.query("update orders set placed_at = now() - interval '4 minutes' where id = $1", [o3.order_id]);
    assert.equal((await s.track(user, o3.order_id)).status, "PREPARING");
    await assert.rejects(() => s.cancel(user, o3.order_id), /TOO_LATE_TO_CANCEL/);

    // Place order #4 -> backdate 20 min (DELIVERED) -> cancel blocked
    await s.addToCart(user, dIds[0], 1);
    const p4 = await s.preview(user);
    const o4 = await s.place(user, p4.confirmation_id);
    await pool.query("update orders set placed_at = now() - interval '20 minutes' where id = $1", [o4.order_id]);
    assert.equal((await s.track(user, o4.order_id)).status, "DELIVERED");
    await assert.rejects(() => s.cancel(user, o4.order_id), /TOO_LATE_TO_CANCEL/);

    // listOrders returns all 4 scoped to this user
    const orders = await s.listOrders(user);
    assert.equal(orders.length, 4);
    assert.ok(orders.every((o) => [o1.order_id, o2.order_id, o3.order_id, o4.order_id].includes(o.order_id)));
  } finally {
    if (uIds.length) {
      await pool.query("delete from cart_items where user_id = any($1::uuid[])", [uIds]);
      await pool.query("delete from confirmations where user_id = any($1::uuid[])", [uIds]);
      await pool.query("delete from orders where user_id = any($1::uuid[])", [uIds]);
      await pool.query("delete from sessions where user_id = any($1::uuid[])", [uIds]);
      await pool.query("delete from users where id = any($1::uuid[])", [uIds]);
    }
    await pool.query("delete from cart_items where dish_id = any($1::text[])", [dIds]);
    await pool.query("delete from dishes where id = any($1::text[])", [dIds]);
    await pool.query("delete from restaurants where id = any($1::text[])", [rIds]);
  }
});

after(async () => {
  if (hasDb) {
    const { pool } = await import("../lib/db.ts");
    await pool.end();
  }
});
