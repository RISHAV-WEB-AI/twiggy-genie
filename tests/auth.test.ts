import { test } from "node:test";
import assert from "node:assert/strict";
import { hashPassword, verifyPassword } from "../lib/password.ts";

test("scrypt password hashing and timingSafeEqual verification", () => {
  const h1 = hashPassword("correct horse battery staple");
  const h2 = hashPassword("correct horse battery staple");
  assert.notEqual(h1, h2, "random salt should produce unique hashes");
  assert.equal(verifyPassword("correct horse battery staple", h1), true);
  assert.equal(verifyPassword("wrong password", h1), false);
  const [salt, hex] = h1.split(":");
  const tampered = `${salt}:${hex[0] === "a" ? "b" : "a"}${hex.slice(1)}`;
  assert.equal(verifyPassword("correct horse battery staple", tampered), false);
  assert.equal(verifyPassword("anything", "not-a-valid-hash"), false);
  assert.equal(verifyPassword("anything", ""), false);
});
