import pg from "pg";
import { createHash } from "node:crypto";
export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 3 });
export const sha = (s: string) => createHash("sha256").update(s).digest("hex");
export async function userFromRequest(req: Request) {
  const token = req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) return null;
  return (await pool.query("select * from users where token_hash=$1", [sha(token)])).rows[0] ?? null;
}
