import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const url = process.env.DATABASE_URL ?? "postgres://hyperlist:hyperlist@localhost:5432/hyperlist";

const globalForDb = globalThis as unknown as { hyperlistSql?: ReturnType<typeof postgres> };
const sql = globalForDb.hyperlistSql ?? postgres(url, { max: process.env.NODE_ENV === "production" ? 5 : 10, prepare: false });
if (process.env.NODE_ENV !== "production") globalForDb.hyperlistSql = sql;

export const db = drizzle(sql, { schema });
export { sql };
