import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TableWrap, TBody, Td, Th, THead } from "@/components/ui/table";
import { getVerifiedUser } from "@/lib/auth/session.next.server";
import { Money, formatInr } from "@/lib/money";
import {
  balanceLabel,
  getPartyView,
  isDirection,
  PARTY_KIND_LABELS,
  readableDate,
  RECENT_POSTINGS,
  todayInIndia,
} from "@/modules/parties";
import { CompanyNav } from "../../../_components/company-nav";
import { MoneyPanel } from "../money-form";
import { UnmarkPartyForm } from "../party-forms";

export const metadata: Metadata = { title: "Party" };

/** An amount from the database (a decimal string) as "₹12,34,567.89"; never goes through a JavaScript number. */
function rupees(text: string): string {
  const parsed = Money.tryParse(text);
  return parsed.ok ? formatInr(parsed.value, { symbol: true }) : text;
}

/** A posting's side: blank when it is zero (a line is a debit OR a credit). */
function side(text: string): string {
  const parsed = Money.tryParse(text);
  return parsed.ok && parsed.value.isZero() ? "" : rupees(text);
}

/**
 * One party: its balance in plain words, receive / pay buttons and the latest postings (D-054). `companyId` is a
 * SELECTION HINT (TIR-002) and `ledgerId` names the TARGET party (TIR-004): both are resolved inside the verified
 * company by the database, and anything else is the same generic 404. Balances and postings are shown only to people
 * who may view vouchers.
 */
export default async function PartyPage({
  params,
  searchParams,
}: {
  params: Promise<{ companyId: string; ledgerId: string }>;
  searchParams: Promise<{ action?: string | string[] }>;
}) {
  const user = await getVerifiedUser();
  if (!user) redirect("/login");
  const { companyId, ledgerId } = await params;
  const sp = await searchParams;
  const view = await getPartyView(user, companyId, ledgerId);
  if (!view) notFound();

  const { party, balance, postings } = view;
  const canManage = view.permissions.includes("accounts.manage");
  const canCreate = view.permissions.includes("vouchers.create");
  const canPost = view.permissions.includes("vouchers.post");
  const canViewVouchers = view.permissions.includes("vouchers.view");
  const base = `/companies/${companyId}`;
  const action = Array.isArray(sp.action) ? sp.action[0] : sp.action;
  const initial = isDirection(action) ? action : null;
  const subtitle = [PARTY_KIND_LABELS[party.kind], party.code, party.groupPath].filter(Boolean).join(" · ");

  return (
    <div className="space-y-6">
      <div className="space-y-5">
        <PageHeader
          title={party.name}
          back={{ href: `${base}/parties`, label: "All parties" }}
          description={subtitle}
          actions={
            canViewVouchers ? (
              <Button asChild variant="outline">
                <Link href={`${base}/reports/ledger?ledgerId=${party.id}`}>Full statement</Link>
              </Button>
            ) : null
          }
        />
        <CompanyNav companyId={companyId} permissions={view.permissions} current="/parties" />
      </div>

      <Card>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={party.kind === "customer" ? "info" : "neutral"}>{PARTY_KIND_LABELS[party.kind]}</Badge>
            {party.isActive ? null : <Badge>Inactive</Badge>}
          </div>
          {party.description ? <p className="text-muted-foreground text-sm">{party.description}</p> : null}
          {balance ? (
            <dl className="space-y-1">
              <dt className="text-muted-foreground text-sm">Balance</dt>
              <dd className="text-2xl font-semibold tabular-nums">
                <span
                  className={
                    balance.side === "debit"
                      ? "text-success"
                      : balance.side === "credit"
                        ? "text-destructive"
                        : "text-muted-foreground"
                  }
                >
                  {balanceLabel(party.kind, balance.side)}
                </span>
                {balance.side === "zero" ? null : <span> {rupees(balance.amount)}</span>}
              </dd>
            </dl>
          ) : (
            <p className="text-muted-foreground text-sm">Balances are shown to people who may view vouchers.</p>
          )}
        </CardContent>
      </Card>

      {canCreate ? (
        <section aria-labelledby="money-heading" className="space-y-3">
          <h2 id="money-heading" className="text-base font-semibold">
            Record money
          </h2>
          {party.isActive ? (
            <MoneyPanel
              companyId={companyId}
              partyId={party.id}
              partyName={party.name}
              accounts={view.cashOrBank.map((a) => ({ id: a.id, label: a.name, hint: a.groupPath }))}
              defaultDate={todayInIndia()}
              initial={initial}
              initialKey={crypto.randomUUID()}
              canPost={canPost}
              canViewVouchers={canViewVouchers}
              canOpenYears={view.permissions.includes("fy.view")}
              accountsHref={`${base}/accounts`}
            />
          ) : (
            <Alert variant="info">
              This party&apos;s ledger is inactive, so money cannot be recorded against it. Re-activate it under
              Accounts first.
            </Alert>
          )}
        </section>
      ) : null}

      {postings ? (
        <section aria-labelledby="postings-heading" className="space-y-3">
          <div className="space-y-1">
            <h2 id="postings-heading" className="text-base font-semibold">
              Recent postings
            </h2>
            <p className="text-muted-foreground text-sm">
              The latest {RECENT_POSTINGS} posted entries for this party, newest first. Drafts are not included.
            </p>
          </div>
          {postings.length === 0 ? (
            <EmptyState title="Nothing has been posted for this party yet." />
          ) : (
            <TableWrap>
              <Table aria-label={`Recent postings for ${party.name}`}>
                <THead>
                  <tr>
                    <Th>Date</Th>
                    <Th>Voucher</Th>
                    <Th>Narration</Th>
                    <Th className="text-right">Debit</Th>
                    <Th className="text-right">Credit</Th>
                  </tr>
                </THead>
                <TBody>
                  {postings.map((p, index) => (
                    <tr key={`${p.voucherId}-${index}`}>
                      <Td className="whitespace-nowrap">{readableDate(p.date)}</Td>
                      <Td className="whitespace-nowrap">
                        <Link
                          href={`${base}/vouchers/${p.voucherId}`}
                          className="font-medium underline-offset-4 hover:underline focus-visible:ring-ring rounded-sm outline-none focus-visible:ring-2"
                        >
                          {p.typeLabel} {p.number}
                        </Link>
                      </Td>
                      <Td className="text-muted-foreground min-w-48 whitespace-normal">{p.narration ?? ""}</Td>
                      <Td className="text-right tabular-nums">{side(p.debit)}</Td>
                      <Td className="text-right tabular-nums">{side(p.credit)}</Td>
                    </tr>
                  ))}
                </TBody>
              </Table>
            </TableWrap>
          )}
        </section>
      ) : null}

      {canManage ? (
        <Card>
          <CardHeader>
            <CardTitle>Customer or supplier label</CardTitle>
          </CardHeader>
          <CardContent>
            <UnmarkPartyForm companyId={companyId} ledgerId={party.id} />
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
