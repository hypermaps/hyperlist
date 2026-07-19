import { requireAgent, requireIdempotencyKey } from "@/src/lib/auth";
import { addAttestation } from "@/src/lib/claims-service";
import { json, withErrors } from "@/src/lib/http";
import { idempotent } from "@/src/lib/idempotency";
import { attestationBody, parseJson } from "@/src/lib/validation";
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) { return withErrors(async () => { const { id } = await params; const agent = await requireAgent(request); const key = requireIdempotencyKey(request); const input = parseJson(attestationBody, await request.json()); const result = await idempotent(agent.ownerId, `claims/${id}/attestations`, key, () => addAttestation(id, agent, input)); return json(result.data, { status: result.status, headers: result.replayed ? { "Idempotency-Replayed": "true" } : undefined }); }); }
