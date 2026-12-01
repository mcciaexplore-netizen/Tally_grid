import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { EmptyState } from "@/components/ui/empty-state";
import { buildHref, FilterChips, TableEmpty } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/page-header";
import { getVerifiedUser } from "@/lib/auth/session.next.server";
import { AUDIT_PAGE_SIZE, getAuditEvents } from "@/modules/audit";
import { readInCompany } from "@/lib/tenant.server";
import { CompanyNav } from "../../_components/company-nav";
import { AuditTable, type AuditRow } from "./audit-table";

export const metadata: Metadata = { title: "Audit log" };

// `users` and `session` events carry no company, so they are never part of a company's log (platform level).
const ENTITIES = [
  "companies",
  "memberships",
  "roles",
  "financial_years",
  "invitations",
  "account_groups",
  "ledgers",
  "vouchers",
];

/** "financial_years" -> "Financial years". */
function filterLabel(entityType: string): string {
  const words = entityType.replaceAll("_", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * Audit viewer stub (D-041). `companyId` is a SELECTION HINT (tenant-input review TIR-002); membership and
 * `audit.view` are verified in the database. Read-only; shows column NAMES that changed, never personal values.
 */
export default async function AuditPage({
  params,
  searchParams,
}: {
  params: Promise<{ companyId: string }>;
  searchParams: Promise<{ entity?: string | string[] }>;
}) {
  const user = await getVerifiedUser();
  if (!user) redirect("/login");
  const { companyId } = await params;
  const { entity: rawEntity } = await searchParams;
  const entity = Array.isArray(rawEntity) ? rawEntity[0] : rawEntity;
  const events = await getAuditEvents(user, companyId, entity);
  if (!events) notFound();
  const permissions = (await readInCompany(user, companyId, null, async (c) => [...c.permissions].sort())) ?? [];

  const base = `/companies/${companyId}/audit`;
  // An entity that is not in the usual list (for example `voucher_reversals`, reached by an address) still shows as the
  // chosen filter, so the person can see why the list is narrower.
  const entities =
    entity && !ENTITIES.includes(entity) && /^[a-z][a-z0-9_.]{0,63}$/.test(entity) ? [...ENTITIES, entity] : ENTITIES;

  const rows: AuditRow[] = events.map((e) => ({
    id: e.id,
    at: e.at,
    actor: e.actorUserId ? e.actorUserId.slice(0, 8) : null,
    entityType: e.entityType,
    action: e.action,
    changed: e.changed,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Audit log"
        back={{ href: `/companies/${companyId}`, label: "Back to the company" }}
        description={`Append-only history of changes (the latest ${AUDIT_PAGE_SIZE} are shown). Nothing here is deleted automatically. Retention periods are not final and need accountant and legal review.`}
      />
      <CompanyNav companyId={companyId} permissions={permissions} current="/audit" />

      {events.length === 0 && !entity ? (
        <EmptyState title="No events.">Changes made in this company will be listed here.</EmptyState>
      ) : (
        <AuditTable
          rows={rows}
          empty={
            <TableEmpty title="No events match this filter.">
              Changes of this kind have not been made in this company yet.
            </TableEmpty>
          }
          filters={
            <FilterChips
              label="Filter by what changed"
              heading="Show"
              current={entity ?? null}
              options={[
                { label: "Everything", value: null, href: base },
                ...entities.map((e) => ({
                  label: filterLabel(e),
                  value: e as string | null,
                  href: buildHref(base, { entity: e }),
                })),
              ]}
            />
          }
        />
      )}
    </div>
  );
}
