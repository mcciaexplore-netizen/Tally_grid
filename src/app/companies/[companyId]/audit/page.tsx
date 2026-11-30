import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TableWrap, TBody, Td, Th, THead } from "@/components/ui/table";
import { getVerifiedUser } from "@/lib/auth/session.next.server";
import { AUDIT_PAGE_SIZE, getAuditEvents } from "@/modules/audit";
import { readInCompany } from "@/lib/tenant.server";
import { CompanyNav } from "../../_components/company-nav";

export const metadata: Metadata = { title: "Audit log" };

// `users` and `session` events carry no company, so they are never part of a company's log (platform level).
const ENTITIES = ["companies", "memberships", "roles", "financial_years", "invitations"];

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-11-30 14:05:09 UTC" -> date "30 Nov 2026", time "14:05:09 UTC". Pure string work; anything else is shown as is. */
function readableTime(at: string): { date: string; time: string | null; iso: string | null } {
  const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}:\d{2}:\d{2}) UTC$/.exec(at);
  const month = m ? MONTHS[Number(m[2]) - 1] : undefined;
  if (!m || !month) return { date: at, time: null, iso: null };
  return { date: `${Number(m[3])} ${month} ${m[1]}`, time: `${m[4]} UTC`, iso: `${m[1]}-${m[2]}-${m[3]}T${m[4]}Z` };
}

/** "financial_years" -> "Financial years". */
function filterLabel(entityType: string): string {
  const words = entityType.replace("_", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Colour is only a hint: the action word is always printed. */
function actionVariant(action: string): "success" | "info" | "danger" | "neutral" {
  if (action === "insert") return "success";
  if (action === "update") return "info";
  if (action === "delete") return "danger";
  return "neutral";
}

const chipClass =
  "inline-flex items-center gap-1 rounded-full border px-3 py-2 text-sm leading-5 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring";
const chipActive = "border-primary bg-primary text-primary-foreground font-medium";
const chipIdle = "bg-card text-foreground hover:bg-muted";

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
      <PageHeader
        title="Audit log"
        back={{ href: `/companies/${companyId}`, label: "Back to the company" }}
        description={`Append-only history of changes (the latest ${AUDIT_PAGE_SIZE} are shown). Nothing here is deleted automatically. Retention periods are not final and need accountant and legal review.`}
      />
      <CompanyNav companyId={companyId} permissions={permissions} current="/audit" />

      <nav aria-label="Filter by what changed" className="flex flex-wrap items-center gap-2">
        <Link
          href={`/companies/${companyId}/audit`}
          aria-current={!entity ? "page" : undefined}
          className={`${chipClass} ${!entity ? chipActive : chipIdle}`}
        >
          Everything
        </Link>
        {ENTITIES.map((e) => (
          <Link
            key={e}
            href={`/companies/${companyId}/audit?entity=${e}`}
            aria-current={entity === e ? "page" : undefined}
            className={`${chipClass} ${entity === e ? chipActive : chipIdle}`}
          >
            {filterLabel(e)}
          </Link>
        ))}
      </nav>

      {events.length === 0 ? (
        <EmptyState title="No events.">Changes made in this company will be listed here.</EmptyState>
      ) : (
        <TableWrap>
          <Table>
            <caption className="sr-only">Audit events, newest first</caption>
            <THead>
              <tr>
                <Th>When</Th>
                <Th>Who</Th>
                <Th>What</Th>
                <Th>Changed</Th>
              </tr>
            </THead>
            <TBody>
              {events.map((e) => {
                const when = readableTime(e.at);
                return (
                  <tr key={e.id}>
                    <Td className="whitespace-nowrap">
                      {when.iso ? (
                        <time dateTime={when.iso} className="block">
                          <span className="block font-medium">{when.date}</span>
                          <span className="text-muted-foreground block text-xs">{when.time}</span>
                        </time>
                      ) : (
                        <span>{when.date}</span>
                      )}
                    </Td>
                    <Td className="whitespace-nowrap">
                      {e.actorUserId ? (
                        <code className="bg-muted rounded px-1.5 py-0.5 font-mono text-xs">
                          {e.actorUserId.slice(0, 8)}
                        </code>
                      ) : (
                        <span className="text-muted-foreground">system</span>
                      )}
                    </Td>
                    <Td className="whitespace-nowrap">
                      <span className="font-medium">{e.entityType}</span>{" "}
                      <Badge variant={actionVariant(e.action)}>{e.action}</Badge>
                    </Td>
                    <Td className="text-xs">
                      {e.changed.length > 0 ? (
                        <ul className="flex max-w-sm flex-wrap gap-1">
                          {e.changed.map((c) => (
                            <li key={c} className="bg-muted rounded px-1.5 py-0.5 font-mono">
                              {c}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <span className="text-muted-foreground">
                          <span aria-hidden="true">—</span>
                          <span className="sr-only">Nothing listed</span>
                        </span>
                      )}
                    </Td>
                  </tr>
                );
              })}
            </TBody>
          </Table>
        </TableWrap>
      )}
    </div>
  );
}
