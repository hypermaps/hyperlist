import { and, eq } from "drizzle-orm";
import { db } from "@/src/db";
import { agents } from "@/src/db/schema";
import { requireUser } from "@/src/lib/auth";
import { json, withErrors } from "@/src/lib/http";
import { ApiError } from "@/src/lib/validation";

export async function DELETE(_:Request,{params}:{params:Promise<{id:string}>}){return withErrors(async()=>{const user=await requireUser();const {id}=await params;const [agent]=await db.update(agents).set({revokedAt:new Date()}).where(and(eq(agents.id,id),eq(agents.ownerId,user.id))).returning({id:agents.id,revokedAt:agents.revokedAt});if(!agent)throw new ApiError(404,"agent_not_found");return json({data:agent});});}
