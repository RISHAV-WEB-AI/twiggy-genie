import { test } from "node:test";
import assert from "node:assert/strict";
import { blockedReason, isOpen, cartHash, checkConfirmation, userSaidYes, type Dish } from "../lib/domain/rules.ts";

const dish: Dish = { id: "D1", veg_type: "veg", jain_friendly: false, allergens: ["dairy"], price: 1500 };

test("allergen and diet", () => {
  assert.equal(blockedReason(dish, { diet: "veg", allergens: ["dairy"] }), "ALLERGEN");
  assert.equal(blockedReason(dish, { diet: "jain", allergens: [] }), "DIET");
});

test("overnight hours in IST", () => {
  const r = { is_open: true, open_hours: "18:00-02:00" };
  assert.equal(isOpen(r, new Date("2026-12-25T19:30:00Z")), true); // 01:00 IST
  assert.equal(isOpen(r, new Date("2026-12-25T06:30:00Z")), false); // 12:00 IST
});

test("confirmation", () => {
  const lines = [{ dish, qty: 2 }];
  const c = { userId: "u", cartHash: cartHash(lines, "a"), total: 3000, expiresAt: 100, usedAt: null };
  const now = { userId: "u", lines, address: "a", time: 1 };
  assert.equal(checkConfirmation(c, now), "NEEDS_EXTRA_CONFIRM");
  assert.equal(checkConfirmation(c, { ...now, confirmedTotal: 3000 }), null);
  assert.equal(checkConfirmation(c, { ...now, time: 100 }), "CONFIRMATION_EXPIRED");
  assert.equal(checkConfirmation(c, { ...now, userId: "x" }), "CONFIRMATION_INVALID");
});

test("yes gate", () => {
  assert.equal(userSaidYes("yes", true), true);
  assert.equal(userSaidYes("yes but make it two", true), false);
  assert.equal(userSaidYes("yes", false), false);
});
