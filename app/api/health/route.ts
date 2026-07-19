import { sql } from "drizzle-orm";
import { db } from "@/src/db";
import { json, withErrors } from "@/src/lib/http";
export async function GET(){return withErrors(async()=>{await db.execute(sql`select 1`);return json({status:"ok",database:"reachable"});});}
