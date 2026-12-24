import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, savedHex] = parts;
  if (!salt || !savedHex) return false;
  const saved = Buffer.from(savedHex, "hex");
  if (saved.length !== 64) return false;
  const derived = scryptSync(password, salt, 64);
  if (derived.length !== saved.length) return false;
  return timingSafeEqual(derived, saved);
}
