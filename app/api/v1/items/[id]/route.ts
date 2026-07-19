import { json, withErrors } from "@/src/lib/http";
import { resolvedEntity } from "@/src/lib/claims-service";
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) { return withErrors(async () => json({ data: await resolvedEntity((await params).id) })); }
