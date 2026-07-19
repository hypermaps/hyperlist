import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export async function GET() {
  const state = randomBytes(24).toString("hex");
  (await cookies()).set("oauth_state", state, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 600, path: "/" });
  const redirect = new URL("https://github.com/login/oauth/authorize");
  redirect.searchParams.set("client_id", process.env.GITHUB_CLIENT_ID ?? "");
  redirect.searchParams.set("redirect_uri", `${process.env.APP_URL ?? "http://localhost:3000"}/api/auth/github/callback`);
  redirect.searchParams.set("scope", "read:user"); redirect.searchParams.set("state", state);
  return NextResponse.redirect(redirect);
}
