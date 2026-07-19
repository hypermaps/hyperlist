import { json, withErrors } from "@/src/lib/http";
import { listBySlug } from "@/src/lib/claims-service";
export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) { return withErrors(async () => { const { slug } = await params; const result = await listBySlug(slug); return json({ data: { ...result.list, fields: result.fields } }); }); }
