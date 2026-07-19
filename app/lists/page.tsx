import Link from "next/link";
import { asc, count, eq } from "drizzle-orm";
import { db } from "@/src/db";
import { entities, lists } from "@/src/db/schema";
export const dynamic = "force-dynamic";
export default async function ListsPage() { const rows = await db.select({ id: lists.id, slug: lists.slug, name: lists.name, description: lists.description, itemCount: count(entities.id) }).from(lists).leftJoin(entities, eq(lists.id,entities.listId)).groupBy(lists.id).orderBy(asc(lists.name)); return <><p className="eyebrow">Public registries</p><h1>Hyperlists</h1><div className="grid">{rows.map((list)=><Link className="card" key={list.id} href={`/lists/${list.slug}`}><h3>{list.name}</h3><p>{list.description}</p><span className="pill">{list.itemCount} items</span></Link>)}</div>{!rows.length&&<p className="muted">No lists yet. An admin can create one through the API.</p>}</> }
