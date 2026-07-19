import Link from "next/link";
import { and, asc, count, eq, isNull } from "drizzle-orm";
import { db } from "@/src/db";
import { entities } from "@/src/db/schema";
import { listBySlug, resolvedEntity } from "@/src/lib/claims-service";
import { confidencePresentation } from "@/src/lib/presentation";

export const dynamic = "force-dynamic";

function displayValue(value: unknown) {
  if (Array.isArray(value)) return value.join(", ");
  return typeof value === "object" ? JSON.stringify(value) : String(value);
}

function websiteHost(value: unknown) {
  if (typeof value !== "string") return null;
  try {
    return new URL(value).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

function displayDate(value: unknown) {
  if (typeof value !== "string") return null;
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" }).format(date);
}

export default async function ListPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { list, fields: schemaFields } = await listBySlug(slug);
  const entityFilter = and(eq(entities.listId, list.id), isNull(entities.redactedAt));
  const [ids, [{ total }]] = await Promise.all([
    db.select({ id: entities.id }).from(entities).where(entityFilter).orderBy(asc(entities.id)).limit(100),
    db.select({ total: count() }).from(entities).where(entityFilter),
  ]);
  const items = await Promise.all(ids.map((item) => resolvedEntity(item.id)));
  const titleKey = schemaFields.find((field) => field.key === "name")?.key
    ?? schemaFields.find((field) => field.identity)?.key
    ?? schemaFields[0]?.key;
  const fieldLabels = new Map(schemaFields.map((field) => [field.key, field.label]));
  const preferredDetails = ["vietnam_presence", "stages", "sectors", "check_size", "headquarters"];
  const orderedDetails = [
    ...preferredDetails.filter((key) => schemaFields.some((field) => field.key === key)),
    ...schemaFields.map((field) => field.key).filter((key) => !preferredDetails.includes(key)),
  ];
  const sortedItems = items.toSorted((a, b) =>
    displayValue(a.fields[titleKey]?.value ?? "").localeCompare(displayValue(b.fields[titleKey]?.value ?? "")),
  );

  return <>
    <section className="list-hero">
      <p className="eyebrow">Living dataset</p>
      <h1>{list.name}</h1>
      <p className="lede">{list.description}</p>
      <div className="list-toolbar">
        <div className="list-stats" aria-label="List summary">
          <span><strong>{total}</strong> tracked records</span>
          <span><strong>{schemaFields.length}</strong> tracked fields</span>
        </div>
        <Link className="schema-link" href={`/api/v1/lists/${slug}/schema`}>View schema <span aria-hidden="true">↗</span></Link>
      </div>
    </section>

    {sortedItems.length > 0 && <section className="list-records" aria-label={`${list.name} records`}>
      {sortedItems.map((item) => {
        const titleField = item.fields[titleKey];
        const signal = confidencePresentation(titleField?.confidence ?? "unknown");
        const type = item.fields.investor_type?.value;
        const status = item.fields.status?.value;
        const website = item.fields.website?.value;
        const lastActivity = displayDate(item.fields.latest_verified_activity?.value);
        const details = orderedDetails
          .filter((key) => ![titleKey, "investor_type", "status", "website", "portfolio_url", "latest_verified_activity"].includes(key))
          .map((key) => [key, item.fields[key]] as const)
          .filter(([, field]) => field?.value !== null && field?.value !== undefined)
          .slice(0, 3);
        const sourcedCount = Object.values(item.fields).filter((field) => field.reasonCodes.includes("sourced")).length;

        return <Link className="record-card" key={item.entity.id} href={`/items/${item.entity.id}`}>
          <div className="record-card__topline">
            <span className={`signal ${signal.className}`}><i aria-hidden="true" />{signal.label}</span>
            {status !== null && status !== undefined && <span className="record-status">{displayValue(status)}</span>}
          </div>
          <div className="record-card__heading">
            <h2>{displayValue(titleField?.value ?? "Untitled item")}</h2>
            {type !== null && type !== undefined && <p>{displayValue(type)}</p>}
          </div>
          <dl className="record-facts">
            {details.map(([key, field]) => <div key={key}>
              <dt>{fieldLabels.get(key) ?? key.replaceAll("_", " ")}</dt>
              <dd>{displayValue(field.value)}</dd>
            </div>)}
          </dl>
          <div className="record-card__footer">
            <span className="record-card__meta">
              <span>{websiteHost(website) ?? `${sourcedCount} sourced field${sourcedCount === 1 ? "" : "s"}`}</span>
              {lastActivity && <span>Activity {lastActivity}</span>}
            </span>
            <span className="record-card__cta">View record <span aria-hidden="true">→</span></span>
          </div>
        </Link>;
      })}
    </section>}

    {!sortedItems.length && <div className="empty-state">
      <p className="eyebrow">Ready for a first signal</p>
      <h2>No records yet</h2>
      <p className="muted">No claims have been published to this list.</p>
    </div>}
  </>;
}
