import Link from "next/link";
import { resolvedEntity } from "@/src/lib/claims-service";
import { confidencePresentation, fieldReasonLabel } from "@/src/lib/presentation";

export const dynamic = "force-dynamic";

export default async function ItemPage({params}:{params:Promise<{id:string}>}) {
  const item = await resolvedEntity((await params).id);
  const titleField = item.fields.name ?? Object.values(item.fields)[0];

  return <>
    <p className="eyebrow"><Link href={`/lists/${item.list.slug}`}>← {item.list.name}</Link></p>
    <h1>{String(titleField?.value ?? "Item")}</h1>
    <div className="table-wrap">
      <table>
        <thead><tr><th>Field</th><th>Resolved value</th><th>Signal</th><th>Why</th></tr></thead>
        <tbody>{Object.entries(item.fields).map(([key,field])=>{
          const signal = confidencePresentation(field.confidence);
          return <tr key={key}>
            <td>{key.replaceAll("_", " ")}</td>
            <td>{typeof field.value === "object" ? JSON.stringify(field.value) : String(field.value)}</td>
            <td><span className={`signal ${signal.className}`}><i aria-hidden="true" />{signal.label}</span></td>
            <td className="muted">{field.reasonCodes.map(fieldReasonLabel).join(" · ")}</td>
          </tr>;
        })}</tbody>
      </table>
    </div>
    <h2>Audit via API</h2>
    <p className="muted">The API response includes every competing claim, its score, and resolution version.</p>
    <pre><code>{`GET /api/v1/items/${item.entity.id}`}</code></pre>
  </>;
}
