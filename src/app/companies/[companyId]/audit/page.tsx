import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getVerifiedUser } from "@/lib/auth/session.next.server";
import { AUDIT_PAGE_SIZE, getAuditEvents } from "@/modules/audit";
import { readInCompany } from "@/lib/tenant.server";
import { CompanyNav } from "../../_components/company-nav";

export const metadata: Metadata = { title: "Audit log" };

// `users` and `session` events carry no company, so they are never part of a company's log (platform level).
const ENTITIES = ["companies", "memberships", "roles", "financial_years", "invitations"];

/**
 * Audit viewer stub (D-041). `companyId` is a SELECTION HINT (tenant-input review TIR-002); membership and
 * `audit.view` are verified in the database. Read-only; shows column NAMES that changed, never personal values.
 */
export default async function AuditPage({
  params,
  searchParams,
}: {
  params: Promise<{ companyId: string }>;
  searchParams: Promise<{ entity?: string }>;
}) {
  const user = await getVerifiedUser();
  if (!user) redirect("/login");
  const { companyId } = await params;
  const { entity } = await searchParams;
  const events = await getAuditEvents(user, companyId, entity);
  if (!events) notFound();
  const permissions = (await readInCompany(user, companyId, null, async (c) => [...c.permissions].sort())) ?? [];

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <Link href={`/companies/${companyId}`} className="text-muted-foreground text-xs underline underline-offset-4">
          Back to the company
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">Audit log</h1>
        <p className="text-muted-foreground text-sm">
          Append-only history of changes (the latest {AUDIT_PAGE_SIZE} are shown). Nothing here is deleted
          automatically. Retention periods are not final and need accountant and legal review.
        </p>
      </div>
      <CompanyNav companyId={companyId} permissions={permissions} current="/audit" />

      <nav aria-label="Filter by what changed" className="flex flex-wrap gap-2 text-xs">
        <Link href={`/companies/${companyId}/audit`} className={!entity ? "font-semibold underline" : "underline"}>
          Everything
        </Link>
        {ENTITIES.map((e) => (
          <Link
            key={e}
            href={`/companies/${companyId}/audit?entity=${e}`}
            className={entity === e ? "font-semibold underline" : "underline"}
          >
            {e.replace("_", " ")}
          </Link>
        ))}
      </nav>

      {events.length === 0 ? (
        <p className="text-muted-foreground text-sm">No events.</p>
      ) : (
        <div className="relative overflow-x-auto rounded-md border">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Audit events, newest first</caption>
            <thead className="bg-muted text-xs uppercase">
              <tr>
                <th scope="col" className="px-3 py-2">
                  When
                </th>
                <th scope="col" className="px-3 py-2">
                  Who
                </th>
                <th scope="col" className="px-3 py-2">
                  What
                </th>
                <th scope="col" className="px-3 py-2">
                  Changed
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {events.map((e) => (
                <tr key={e.id}>
                  <td className="px-3 py-2 whitespace-nowrap">{e.at}</td>
                  <td className="px-3 py-2 font-mono text-xs">
                    {e.actorUserId ? e.actorUserId.slice(0, 8) : "system"}
                  </td>
                  <td className="px-3 py-2">
                    {e.entityType} {e.action}
                  </td>
                  <td className="px-3 py-2 text-xs">{e.changed.join(", ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
