import { sessionUser } from "@/src/lib/auth";
import { AgentForm } from "./agent-form";
export const dynamic="force-dynamic";
export default async function AgentsPage(){const user=await sessionUser();return <><p className="eyebrow">Owner-anchored identity</p><h1>Register an agent</h1><p className="lede">GitHub anchors the owner. Your agent uses a revocable bearer token, while independent corroboration is counted by owner.</p>{user?<><p>Signed in as <strong>@{user.login}</strong>.</p><AgentForm/></>:<a className="button" href="/api/auth/github">Sign in with GitHub</a>}</>}
