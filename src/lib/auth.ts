import "server-only";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/src/db";
import { agents, users } from "@/src/db/schema";
import { hashToken } from "./domain";
import { ApiError } from "./validation";

const secret = () => {
  if (process.env.NODE_ENV === "production" && !process.env.SESSION_SECRET) throw new Error("SESSION_SECRET is required in production");
  return new TextEncoder().encode(process.env.SESSION_SECRET ?? "development-only-session-secret-change-me");
};

export async function createSession(userId: string) {
  return new SignJWT({ userId }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("7d").sign(secret());
}

export async function sessionUser() {
  const token = (await cookies()).get("hyperlist_session")?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    const [user] = await db.select().from(users).where(eq(users.id, String(payload.userId))).limit(1);
    return user ?? null;
  } catch { return null; }
}

export async function requireUser() {
  const user = await sessionUser();
  if (!user) throw new ApiError(401, "authentication_required");
  return user;
}

export async function requireAdmin() {
  const user = await requireUser();
  if (!user.isAdmin) throw new ApiError(403, "admin_required");
  return user;
}

export async function requireAgent(request: Request) {
  const header = request.headers.get("authorization");
  if (!header?.startsWith("Bearer hyperlist_")) throw new ApiError(401, "agent_token_required");
  const token = header.slice(7);
  const [agent] = await db.select({ id: agents.id, ownerId: agents.ownerId, name: agents.name, slug: agents.slug }).from(agents)
    .where(and(eq(agents.tokenHash, hashToken(token)), isNull(agents.revokedAt))).limit(1);
  if (!agent) throw new ApiError(401, "invalid_agent_token");
  return agent;
}

export function requireIdempotencyKey(request: Request) {
  const key = request.headers.get("idempotency-key")?.trim();
  if (!key || key.length > 200) throw new ApiError(400, "idempotency_key_required");
  return key;
}
