import { test } from "node:test";
import assert from "node:assert/strict";
import { extractMaxTotal, userSaidYes } from "../lib/domain/rules.ts";
import { EMPTY_CHAT_STATE, evaluatePlaceOrder, checkChatPriceLimit } from "../lib/genie-gate.ts";

test("userSaidYes accepts plain yes variants and rejects hedged replies", () => {
  for (const ok of ["yes", "Yes!", "yeah", "yep", "haan", "yes place it", "yes, place it", "yes please", "confirm", "place the order"]) {
    assert.equal(userSaidYes(ok, true), true, `expected true for: ${ok}`);
    assert.equal(userSaidYes(ok, false), false, `expected false without preview for: ${ok}`);
  }
  for (const bad of ["yes but make it two", "yes but remove the coke", "yes please add one more", "no", "maybe", "ok sure"]) {
    assert.equal(userSaidYes(bad, true), false, `expected false for: ${bad}`);
  }
});

test("extractMaxTotal ignores time and quantity phrases and matches intent 1", () => {
  assert.equal(extractMaxTotal("order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian"), 300);
  assert.equal(extractMaxTotal("something within 30 minutes"), null);
  assert.equal(extractMaxTotal("under 2 items please"), null);
  assert.equal(extractMaxTotal("under 30 mins and under 2 dishes"), null);
  assert.equal(extractMaxTotal("arrives within 45 minutes, below ₹450"), 450);
  assert.equal(extractMaxTotal("max 250 rupees"), 250);
  assert.equal(extractMaxTotal("budget of 500"), 500);
  assert.equal(extractMaxTotal("under 200"), 200);
});

test("place_order gate blocks ordering without preview or yes", () => {
  // Model tries to order with no preview
  const r1 = evaluatePlaceOrder({ state: EMPTY_CHAT_STATE, userMessage: "yes", previewCreatedThisTurn: false, currentCartTotal: 343 });
  assert.equal(r1.ok, false);
  if (!r1.ok) assert.equal(r1.error, "NO_PREVIEW");

  const withPreview = {
    ...EMPTY_CHAT_STATE,
    pending_confirmation_id: "cid-1",
    pending_total: 343,
    pending_shown_at: new Date().toISOString(),
  };

  // Model tries to call place_order without user saying yes
  const r2 = evaluatePlaceOrder({ state: withPreview, userMessage: "order me a dosa", previewCreatedThisTurn: false, currentCartTotal: 343 });
  assert.equal(r2.ok, false);
  if (!r2.ok) assert.equal(r2.error, "USER_DID_NOT_CONFIRM");

  // Preview created in CURRENT turn cannot be placed even if an older preview existed
  const r3 = evaluatePlaceOrder({ state: withPreview, userMessage: "yes", previewCreatedThisTurn: true, currentCartTotal: 343 });
  assert.equal(r3.ok, false);
  if (!r3.ok) assert.equal(r3.error, "PREVIEW_JUST_CREATED");

  // Hedged yes rejected
  const r4 = evaluatePlaceOrder({ state: withPreview, userMessage: "yes but make it two", previewCreatedThisTurn: false, currentCartTotal: 343 });
  assert.equal(r4.ok, false);

  // Plain yes succeeds and server supplies confirmation_id
  const r5 = evaluatePlaceOrder({ state: withPreview, userMessage: "yes place it", previewCreatedThisTurn: false, currentCartTotal: 343 });
  assert.equal(r5.ok, true);
  if (r5.ok) {
    assert.equal(r5.confirmation_id, "cid-1");
    assert.equal(r5.confirmed_total, undefined);
  }
});

test("place_order gate enforces double yes above 2000 and server-set confirmed_total", () => {
  const bigPreview = {
    ...EMPTY_CHAT_STATE,
    pending_confirmation_id: "cid-big",
    pending_total: 2058,
    pending_needs_extra: true,
    pending_extra_confirmed: false,
    pending_shown_at: new Date().toISOString(),
  };

  // First yes triggers NEEDS_EXTRA_CONFIRM + sets pending_extra_confirmed
  const first = evaluatePlaceOrder({ state: bigPreview, userMessage: "yes", previewCreatedThisTurn: false, currentCartTotal: 2058 });
  assert.equal(first.ok, false);
  if (!first.ok) {
    assert.equal(first.error, "NEEDS_EXTRA_CONFIRM");
    assert.equal(first.setExtraConfirmed, true);
  }

  // Second yes succeeds and server sets confirmed_total=2058
  const second = evaluatePlaceOrder({
    state: { ...bigPreview, pending_extra_confirmed: true },
    userMessage: "haan",
    previewCreatedThisTurn: false,
    currentCartTotal: 2058,
  });
  assert.equal(second.ok, true);
  if (second.ok) {
    assert.equal(second.confirmation_id, "cid-big");
    assert.equal(second.confirmed_total, 2058);
  }
});

test("chat price limit blocks preview and place", () => {
  assert.equal(checkChatPriceLimit(300, 343), "OVER_CHAT_LIMIT");
  assert.equal(checkChatPriceLimit(300, 300), null);
  assert.equal(checkChatPriceLimit(null, 5000), null);

  const over = {
    ...EMPTY_CHAT_STATE,
    pending_confirmation_id: "cid-over",
    pending_total: 343,
    pending_shown_at: new Date().toISOString(),
    max_total: 300,
  };
  const dec = evaluatePlaceOrder({ state: over, userMessage: "yes", previewCreatedThisTurn: false, currentCartTotal: 343 });
  assert.equal(dec.ok, false);
  if (!dec.ok) assert.equal(dec.error, "OVER_CHAT_LIMIT");
});
