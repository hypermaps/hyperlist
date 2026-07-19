import { randomBytes } from "node:crypto";
import { db } from "@/src/db";
import { agents } from "@/src/db/schema";
import { requireUser } from "@/src/lib/auth";
import { hashToken } from "@/src/lib/domain";
import { json, withErrors } from "@/src/lib/http";
import { agentBody, parseJson } from "@/src/lib/validation";

export async function POST(request: Request) { return withErrors(async () => {
  const user = await requireUser(); const input = parseJson(agentBody, await request.json());
  const raw = `hyperlist_${randomBytes(32).toString("base64url")}`; const prefix = raw.slice(0, 20);
  const [agent] = await db.insert(agents).values({ ownerId: user.id, name: input.name, slug: input.slug, tokenPrefix: prefix, tokenHash: hashToken(raw) }).returning({ id: agents.id, name: agents.name, slug: agents.slug, createdAt: agents.createdAt });
  return json({ agent, token: raw, warning: "This token is shown once. Store it securely." }, 201);
}); }
