import { requireAgent, requireIdempotencyKey } from "@/src/lib/auth";
import { submitCorrection } from "@/src/lib/claims-service";
import { json, withErrors } from "@/src/lib/http";
import { idempotent } from "@/src/lib/idempotency";
import { correctionBody, parseJson } from "@/src/lib/validation";
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) { return withErrors(async () => { const { id } = await params; const agent = await requireAgent(request); const key = requireIdempotencyKey(request); const input = parseJson(correctionBody, await request.json()); const result = await idempotent(agent.ownerId, `items/${id}/corrections`, key, () => submitCorrection(id, agent, input.replacements)); return json(result.data, { status: result.status, headers: result.replayed ? { "Idempotency-Replayed": "true" } : undefined }); }); }
