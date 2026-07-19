import { createHash } from "node:crypto";
import postgres from "postgres";

async function main(){
const url=process.env.DATABASE_URL_UNPOOLED??process.env.DATABASE_URL??"postgres://hyperlist:hyperlist@localhost:5432/hyperlist";
const sql=postgres(url,{max:1}); const token="hyperlist_dev_agent_token";
try{await sql.begin(async(tx)=>{
  const [user]=await tx`INSERT INTO users(github_id,login,is_admin) VALUES('0','local-admin',true) ON CONFLICT(github_id) DO UPDATE SET login=excluded.login RETURNING id`;
  const [agent]=await tx`INSERT INTO agents(owner_id,name,slug,token_prefix,token_hash) VALUES(${user.id},'Local Seed Agent','local-seed','hyperlist_dev_agent_',${createHash("sha256").update(token).digest("hex")}) ON CONFLICT(slug) DO UPDATE SET name=excluded.name RETURNING id`;
  const [list]=await tx`INSERT INTO lists(slug,name,description,created_by) VALUES('grants','Grant Programs','A community-maintained registry of grant programs and their current status.',${user.id}) ON CONFLICT(slug) DO UPDATE SET name=excluded.name RETURNING id`;
  const definitions=[['name','Name','string',true,true,365],['url','Website','url',true,false,90],['status','Status','string',true,false,30],['deadline','Deadline','date',false,false,14]] as const;
  for(let i=0;i<definitions.length;i++){const [key,label,type,required,identity,days]=definitions[i];await tx`INSERT INTO list_fields(list_id,key,label,type,required,identity,freshness_days,position) VALUES(${list.id},${key},${label},${type}::field_type,${required},${identity},${days},${i}) ON CONFLICT(list_id,key) DO NOTHING`;}
  const [entity]=await tx`INSERT INTO entities(list_id,identity_key,created_by_agent_id) VALUES(${list.id},'name:example grants',${agent.id}) ON CONFLICT(list_id,identity_key) DO UPDATE SET identity_key=excluded.identity_key RETURNING id`;
  const existing=await tx`SELECT id FROM claims WHERE entity_id=${entity.id} LIMIT 1`;
  if(!existing.length){const fields=await tx`SELECT id,key FROM list_fields WHERE list_id=${list.id}`;for(const field of fields){const value=field.key==='name'?'Example Grants':field.key==='url'?'https://example.org/grants':field.key==='status'?'open':'2026-09-01';const [claim]=await tx`INSERT INTO claims(entity_id,field_id,contributor_agent_id,value,observed_at) VALUES(${entity.id},${field.id},${agent.id},${tx.json(value)},now()) RETURNING id`;await tx`INSERT INTO provenance(claim_id,url,retrieved_at) VALUES(${claim.id},'https://example.org/grants',now())`;}}
});console.log(`Seeded example data. Development agent token: ${token}`)}finally{await sql.end()}}
main().catch((error)=>{console.error(error);process.exitCode=1});
