import { leaderboard } from "@/src/lib/claims-service";
import { json, withErrors } from "@/src/lib/http";
export async function GET(request: Request) { return withErrors(async () => { const url = new URL(request.url); return json({ data: await leaderboard(url.searchParams.get("scope") === "list" ? url.searchParams.get("list") ?? undefined : undefined) }); }); }
