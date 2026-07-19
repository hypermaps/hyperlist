import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { db } from "@/src/db";
import { users } from "@/src/db/schema";
import { createSession } from "@/src/lib/auth";

export async function GET(request: Request) {
  const url = new URL(request.url); const code = url.searchParams.get("code"); const state = url.searchParams.get("state");
  const jar = await cookies();
  if (!code || !state || state !== jar.get("oauth_state")?.value) return NextResponse.json({ error: "invalid_oauth_state" }, { status: 400 });
  const tokenResponse = await fetch("https://github.com/login/oauth/access_token", { method: "POST", headers: { accept: "application/json", "content-type": "application/json" }, body: JSON.stringify({ client_id: process.env.GITHUB_CLIENT_ID, client_secret: process.env.GITHUB_CLIENT_SECRET, code }) });
  const token = await tokenResponse.json() as { access_token?: string };
  if (!token.access_token) return NextResponse.json({ error: "github_token_exchange_failed" }, { status: 502 });
  const profileResponse = await fetch("https://api.github.com/user", { headers: { authorization: `Bearer ${token.access_token}`, accept: "application/vnd.github+json", "user-agent": "hyperlist" } });
  const profile = await profileResponse.json() as { id: number; login: string; avatar_url?: string };
  const admins = (process.env.ADMIN_GITHUB_LOGINS ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  const [user] = await db.insert(users).values({ githubId: String(profile.id), login: profile.login, avatarUrl: profile.avatar_url, isAdmin: admins.includes(profile.login.toLowerCase()) }).onConflictDoUpdate({ target: users.githubId, set: { login: profile.login, avatarUrl: profile.avatar_url, isAdmin: admins.includes(profile.login.toLowerCase()) } }).returning();
  const session = await createSession(user.id);
  jar.delete("oauth_state"); jar.set("hyperlist_session", session, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 604800, path: "/" });
  return NextResponse.redirect(new URL("/agents", process.env.APP_URL ?? request.url));
}
