import pg from "pg";
import { readFileSync } from "node:fs";
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
await db.query(readFileSync("db/schema.sql", "utf8"));
for (const t of ["restaurants", "dishes"])
  await db.query(`insert into ${t} select * from json_populate_recordset(null::${t},$1) on conflict do nothing`,
    [readFileSync(`data/${t}.json`, "utf8")]); // description is dropped on purpose
await db.end();
