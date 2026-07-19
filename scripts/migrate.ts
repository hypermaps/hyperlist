import postgres from "postgres";
import { readFile } from "node:fs/promises";

async function main() {
  const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL_UNPOOLED or DATABASE_URL is required");
  const sql = postgres(url, { max: 1 });
  try {
    const exists = await sql`SELECT to_regclass('public.users') AS table`;
    if (exists[0]?.table) console.log("Database is already initialized.");
    else {
      const migration = await readFile(new URL("../drizzle/0000_initial.sql", import.meta.url), "utf8");
      await sql.unsafe(migration);
      console.log("Applied drizzle/0000_initial.sql");
    }
  } finally { await sql.end(); }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
