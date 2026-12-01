import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TableWrap, TBody, Td, Th, THead } from "@/components/ui/table";
import { getVerifiedUser } from "@/lib/auth/session.next.server";
import { Money, formatInr } from "@/lib/money";
import {
  balanceLabel,
  getPartiesView,
  PARTY_KIND_LABELS,
  parseFilter,
  type PartyFilter,
  type PartyRow,
} from "@/modules/parties";
import { CompanyNav } from "../../_components/company-nav";
import { PartyActions } from "./party-forms";

export const metadata: Metadata = { title: "Parties" };

const chipClass =
  "inline-flex items-center gap-1 rounded-full border px-3 py-2 text-sm leading-5 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring";
const chipActive = "border-primary bg-primary text-primary-foreground font-medium";
const chipIdle = "bg-card text-foreground hover:bg-muted";

/** An amount from the database (a decimal string) as "₹12,34,567.89". Never goes through a JavaScript number. */
function rupees(text: string): string {
  const parsed = Money.tryParse(text);
  return parsed.ok ? formatInr(parsed.value, { symbol: true }) : text;
}

/** The balance of one party in plain words, with a word as well as a colour for each case. */
function Balance({ row }: { row: PartyRow }) {
  if (row.balance === null || row.side === null) return null;
  const label = balanceLabel(row.kind, row.side);
  if (row.side === "zero") return <span className="text-muted-foreground">{label}</span>;
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-1.5">
      <span className={row.side === "debit" ? "text-success font-medium" : "text-destructive font-medium"}>
        {label}
      </span>
      <span className="font-medium tabular-nums">{rupees(row.balance)}</span>
    </span>
  );
}

const FILTERS: { value: PartyFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "customer", label: "Customers" },
  { value: "supplier", label: "Suppliers" },
];

/**
 * Parties: your customers and suppliers, who owes you and whom you owe (D-054). `companyId` is a SELECTION HINT
 * (tenant-input review TIR-002); membership and `accounts.view` are verified in the database. A party is an ordinary
 * ledger with a label, so nothing here changes the books; balances come from POSTED vouchers only and are shown only to
 * people who may view vouchers.
 */
export default async function PartiesPage({
  params,
  searchParams,
}: {
  params: Promise<{ companyId: string }>;
  searchParams: Promise<{ kind?: string | string[]; notice?: string | string[] }>;
}) {
  const user = await getVerifiedUser();
  if (!user) redirect("/login");
  const { companyId } = await params;
  const sp = await searchParams;
  const filter = parseFilter(sp.kind);
  const view = await getPartiesView(user, companyId, { kind: filter === "all" ? null : filter });
  if (!view) notFound();
  const canManage = view.permissions.includes("accounts.manage");
  const canCreate = view.permissions.includes("vouchers.create");
  const showBalances = view.totals !== null;
  const unmarked = (Array.isArray(sp.notice) ? sp.notice[0] : sp.notice) === "unmarked";
  const base = `/companies/${companyId}/parties`;
  const counts = { all: view.counts.all, customer: view.counts.customer, supplier: view.counts.supplier };

  return (
    <div className="space-y-6">
      <div className="space-y-5">
        <PageHeader
          title="Parties"
          back={{ href: `/companies/${companyId}`, label: "Back to the company" }}
          description="Your customers and suppliers: who owes you and whom you owe. A party is an ordinary ledger with a label, so nothing here changes your books."
        />
        <CompanyNav companyId={companyId} permissions={view.permissions} current="/parties" />
      </div>

      {unmarked ? (
        <Alert variant="success" role="status">
          The ledger is no longer listed as a party. Its balance and postings are unchanged.
        </Alert>
      ) : null}

      {view.totals ? (
        <section aria-label="Totals" className="grid gap-4 sm:grid-cols-2">
          <Card>
            <CardContent>
              <dl className="space-y-1">
                <dt className="text-muted-foreground text-sm">You will receive</dt>
                <dd className="text-success text-2xl font-semibold tabular-nums">{rupees(view.totals.toReceive)}</dd>
              </dl>
            </CardContent>
          </Card>
          <Card>
            <CardContent>
              <dl className="space-y-1">
                <dt className="text-muted-foreground text-sm">You will pay</dt>
                <dd className="text-destructive text-2xl font-semibold tabular-nums">{rupees(view.totals.toPay)}</dd>
              </dl>
            </CardContent>
          </Card>
        </section>
      ) : null}

      {canManage ? (
        <PartyActions
          companyId={companyId}
          groups={view.groups.map((g) => ({ id: g.id, label: g.path }))}
          defaultGroups={view.defaultGroups}
          ledgers={view.unmarkedLedgers.map((l) => ({ id: l.id, label: l.name, hint: l.groupPath }))}
        />
      ) : null}

      {view.counts.all === 0 && view.parties.length === 0 ? (
        <EmptyState title="No parties yet.">
          {canManage ? (
            <>
              A party is a customer or a supplier. Use <strong>Add party</strong> to create one, or{" "}
              <strong>Mark an existing ledger as a party</strong> to use a ledger you already have, for example one
              under Sundry Debtors. Nothing changes in your books either way.
            </>
          ) : (
            "Someone with permission to manage accounts needs to add the first customer or supplier."
          )}
        </EmptyState>
      ) : (
        <section aria-labelledby="parties-heading" className="space-y-3">
          <h2 id="parties-heading" className="sr-only">
            List of parties
          </h2>
          <nav aria-label="Filter parties" className="flex flex-wrap items-center gap-2">
            {FILTERS.map((f) => (
              <Link
                key={f.value}
                href={f.value === "all" ? base : `${base}?kind=${f.value}`}
                aria-current={filter === f.value ? "page" : undefined}
                className={`${chipClass} ${filter === f.value ? chipActive : chipIdle}`}
              >
                {f.label} <span className="tabular-nums">({counts[f.value]})</span>
              </Link>
            ))}
          </nav>

          {view.parties.length === 0 ? (
            <EmptyState title={filter === "customer" ? "No customers yet." : "No suppliers yet."}>
              Try the All view, or add one with Add party.
            </EmptyState>
          ) : (
            <TableWrap>
              <Table aria-label="Parties" className="min-w-0 sm:min-w-max">
                <THead>
                  <tr>
                    <Th>Party</Th>
                    <Th className="hidden sm:table-cell">Type</Th>
                    {showBalances ? <Th className="hidden sm:table-cell">Balance</Th> : null}
                    {canCreate ? (
                      <Th>
                        <span className="sr-only">Actions</span>
                      </Th>
                    ) : null}
                  </tr>
                </THead>
                <TBody>
                  {view.parties.map((p) => (
                    <tr key={p.id} className={p.isActive ? undefined : "text-muted-foreground bg-muted/30"}>
                      <Td>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <Link
                            href={`${base}/${p.id}`}
                            className="font-medium underline-offset-4 hover:underline focus-visible:ring-ring rounded-sm outline-none focus-visible:ring-2"
                          >
                            {p.name}
                          </Link>
                          {p.isActive ? null : <Badge>Inactive</Badge>}
                        </div>
                        {p.code ? <div className="text-muted-foreground text-xs">{p.code}</div> : null}
                        {/* On a narrow screen the type and balance sit under the name instead of in their own columns. */}
                        <div className="mt-1.5 space-y-1 sm:hidden">
                          <Badge variant={p.kind === "customer" ? "info" : "neutral"}>
                            {PARTY_KIND_LABELS[p.kind]}
                          </Badge>
                          {showBalances ? (
                            <div>
                              <Balance row={p} />
                            </div>
                          ) : null}
                        </div>
                      </Td>
                      <Td className="hidden sm:table-cell">
                        <Badge variant={p.kind === "customer" ? "info" : "neutral"}>{PARTY_KIND_LABELS[p.kind]}</Badge>
                      </Td>
                      {showBalances ? (
                        <Td className="hidden sm:table-cell">
                          <Balance row={p} />
                        </Td>
                      ) : null}
                      {canCreate ? (
                        <Td>
                          {p.isActive ? (
                            <div className="flex flex-wrap items-center gap-2">
                              <Button asChild size="sm" variant="outline">
                                <Link
                                  href={`${base}/${p.id}?action=receive`}
                                  aria-label={`Receive money from ${p.name}`}
                                >
                                  Receive
                                </Link>
                              </Button>
                              <Button asChild size="sm" variant="outline">
                                <Link href={`${base}/${p.id}?action=pay`} aria-label={`Pay money to ${p.name}`}>
                                  Pay
                                </Link>
                              </Button>
                            </div>
                          ) : null}
                        </Td>
                      ) : null}
                    </tr>
                  ))}
                </TBody>
              </Table>
            </TableWrap>
          )}
          {showBalances ? (
            <p className="text-muted-foreground text-xs">
              Balances count posted vouchers only; drafts are not included. “You will receive” adds up every balance in
              your favour and “You will pay” every balance in the other party’s favour, customers and suppliers
              together.
            </p>
          ) : (
            <p className="text-muted-foreground text-xs">Balances are shown to people who may view vouchers.</p>
          )}
        </section>
      )}
    </div>
  );
}
