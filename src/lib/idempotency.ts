import { and, eq } from "drizzle-orm";
import { db } from "@/src/db";
import { idempotencyKeys } from "@/src/db/schema";
import { ApiError } from "./validation";

export async function idempotent<T>(ownerId: string, route: string, key: string, operation: () => Promise<T>): Promise<{ status: number; data: T; replayed: boolean }> {
  const match = and(eq(idempotencyKeys.ownerId, ownerId), eq(idempotencyKeys.route, route), eq(idempotencyKeys.key, key));
  const [reservation] = await db.insert(idempotencyKeys).values({ ownerId, route, key, status: 0, response: {} }).onConflictDoNothing().returning();
  if (!reservation) {
    const [prior] = await db.select().from(idempotencyKeys).where(match).limit(1);
    if (prior?.status === 0) throw new ApiError(409, "idempotency_request_in_progress");
    if (prior) return { status: prior.status, data: prior.response as T, replayed: true };
    throw new ApiError(409, "idempotency_race_retry");
  }
  try {
    const data = await operation();
    await db.update(idempotencyKeys).set({ status: 201, response: data as object }).where(match);
    return { status: 201, data, replayed: false };
  } catch (error) {
    await db.delete(idempotencyKeys).where(match);
    throw error;
  }
}
