import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TableWrap, TBody, Td, Th, THead } from "@/components/ui/table";
import { getVerifiedUser } from "@/lib/auth/session.next.server";
import {
  getNumberFormats,
  getVoucherList,
  isVoucherStatus,
  isVoucherType,
  numberLabel,
  readableDate,
  VOUCHER_STATUS_LABELS,
  VOUCHER_STATUSES,
  VOUCHER_TYPE_LABELS,
  VOUCHER_TYPES,
} from "@/modules/vouchers";
import { CompanyNav } from "../../_components/company-nav";
import { FilterChips } from "./filter-chips";
import { one, showAmount } from "./format";
import { NumberingRow } from "./numbering-form";
import { VoucherBadges } from "./voucher-badges";

export const metadata: Metadata = { title: "Vouchers" };

const STATUS_FILTERS: Record<string, string> = { draft: "Drafts", posted: "Posted", discarded: "Discarded" };

/**
 * The voucher list. `companyId` is a SELECTION HINT (tenant-input review TIR-002); membership and `vouchers.view` are
 * verified in the database. Filters are links (search parameters): a value that is not a known status or type is ignored.
 */
export default async function VouchersPage({
  params,
  searchParams,
}: {
  params: Promise<{ companyId: string }>;
  searchParams: Promise<{ status?: string | string[]; type?: string | string[]; notice?: string | string[] }>;
}) {
  const user = await getVerifiedUser();
  if (!user) redirect("/login");
  const { companyId } = await params;
  const query = await searchParams;
  const statusParam = one(query.status);
  const typeParam = one(query.type);
  const status = isVoucherStatus(statusParam) ? statusParam : null;
  const type = isVoucherType(typeParam) ? typeParam : null;
  const notice = one(query.notice);

  const view = await getVoucherList(user, companyId, { status, type });
  if (!view) notFound();
  const canCreate = view.permissions.includes("vouchers.create");
  const canUpdate = view.permissions.includes("company.update");
  const numbering = canUpdate ? await getNumberFormats(user, companyId) : null;

  const base = `/companies/${companyId}/vouchers`;
  const href = (next: { status?: string | null; type?: string | null }) => {
    const search = new URLSearchParams();
    const s = next.status === undefined ? status : next.status;
    const t = next.type === undefined ? type : next.type;
    if (s) search.set("status", s);
    if (t) search.set("type", t);
    const text = search.toString();
    return text ? `${base}?${text}` : base;
  };
  const filtered = status !== null || type !== null;
  // Only people who can enter vouchers are told to add ledgers first; others just see that nothing was entered.
  const noLedgers = view.activeLedgerCount === 0 && canCreate;

  return (
    <div className="space-y-6">
      <div className="space-y-5">
        <PageHeader
          title="Vouchers"
          back={{ href: `/companies/${companyId}`, label: "Back to the company" }}
          description="Payments, receipts, contra entries and journals. A draft can be edited; a posted voucher never changes: a mistake is corrected by reversing it and posting a replacement."
          actions={
            canCreate ? (
              <nav aria-label="Create a voucher" className="flex flex-wrap items-center gap-2">
                {VOUCHER_TYPES.map((t) => (
                  <Link
                    key={t}
                    href={`${base}/new?type=${t}`}
                    className={buttonVariants({ variant: t === "payment" ? "default" : "outline" })}
                  >
                    New {t}
                  </Link>
                ))}
              </nav>
            ) : null
          }
        />
        <CompanyNav companyId={companyId} permissions={view.permissions} current="/vouchers" />
      </div>

      {notice === "discarded" ? (
        <Alert variant="success" role="status">
          Draft discarded. It never reached your books; it stays in the audit history.
        </Alert>
      ) : null}

      {noLedgers ? (
        <Alert variant="warning" role="status">
          You have no active ledgers yet, so there is nothing to enter a voucher against.{" "}
          <Link className="font-medium underline underline-offset-4" href={`/companies/${companyId}/accounts`}>
            Add ledgers in Accounts first
          </Link>
          .
        </Alert>
      ) : null}

      <section aria-labelledby="vouchers-heading" className="space-y-4">
        <h2 id="vouchers-heading" className="sr-only">
          All vouchers
        </h2>
        <div className="space-y-3">
          <FilterChips
            label="Filter by status"
            current={status}
            options={[
              { label: "All", value: null, href: href({ status: null }) },
              ...VOUCHER_STATUSES.map((s) => ({
                label: STATUS_FILTERS[s] ?? VOUCHER_STATUS_LABELS[s],
                value: s as string | null,
                href: href({ status: s }),
              })),
            ]}
          />
          <FilterChips
            label="Filter by type"
            current={type}
            options={[
              { label: "All types", value: null, href: href({ type: null }) },
              ...VOUCHER_TYPES.map((t) => ({
                label: VOUCHER_TYPE_LABELS[t],
                value: t as string | null,
                href: href({ type: t }),
              })),
            ]}
          />
        </div>

        {view.vouchers.length === 0 ? (
          filtered ? (
            <EmptyState
              title="No vouchers match these filters."
              action={
                <Link className={buttonVariants({ variant: "outline" })} href={base}>
                  Show all vouchers
                </Link>
              }
            />
          ) : noLedgers ? (
            <EmptyState
              title="No vouchers yet."
              action={
                <Link className={buttonVariants({ variant: "outline" })} href={`/companies/${companyId}/accounts`}>
                  Add ledgers in Accounts first
                </Link>
              }
            >
              Vouchers are entered against ledgers. Add the ledgers you use, then come back to enter your first voucher.
            </EmptyState>
          ) : (
            <EmptyState title="No vouchers yet.">
              {canCreate
                ? "Choose New payment, New receipt, New contra or New journal above to enter the first one."
                : "Someone with permission to create vouchers needs to enter the first one."}
            </EmptyState>
          )
        ) : (
          <>
            <TableWrap>
              <Table>
                <caption className="sr-only">Vouchers, newest first</caption>
                <THead>
                  <tr>
                    <Th>Date</Th>
                    <Th>Type</Th>
                    <Th>Number</Th>
                    <Th>Narration</Th>
                    <Th className="text-right">Amount (₹)</Th>
                    <Th>Status</Th>
                  </tr>
                </THead>
                <TBody>
                  {view.vouchers.map((v) => (
                    <tr key={v.id}>
                      <Td className="whitespace-nowrap">
                        <time dateTime={v.date}>{readableDate(v.date)}</time>
                      </Td>
                      <Td className="whitespace-nowrap">{VOUCHER_TYPE_LABELS[v.type]}</Td>
                      <Td className="whitespace-nowrap">
                        <Link
                          href={`${base}/${v.id}`}
                          className="text-primary font-medium underline underline-offset-4"
                        >
                          {numberLabel(v.number)}
                          <span className="sr-only">
                            {" "}
                            ({VOUCHER_TYPE_LABELS[v.type]}, {readableDate(v.date)})
                          </span>
                        </Link>
                      </Td>
                      <Td>
                        {v.narration ? (
                          <div className="line-clamp-2 max-w-xs break-words whitespace-normal">{v.narration}</div>
                        ) : (
                          <span className="text-muted-foreground">
                            <span aria-hidden="true">—</span>
                            <span className="sr-only">No narration</span>
                          </span>
                        )}
                      </Td>
                      <Td className="text-right whitespace-nowrap tabular-nums">{showAmount(v.total)}</Td>
                      <Td>
                        <VoucherBadges
                          status={v.status}
                          reversedBy={v.reversedBy}
                          reverses={v.reverses}
                          replaces={v.replaces}
                        />
                      </Td>
                    </tr>
                  ))}
                </TBody>
              </Table>
            </TableWrap>
            {view.truncated ? (
              <p className="text-muted-foreground text-sm">
                Showing the latest {view.limit} vouchers. Use the filters above to narrow the list.
              </p>
            ) : null}
          </>
        )}
      </section>

      {numbering ? (
        <section aria-labelledby="numbering-heading">
          <Card>
            <CardHeader>
              <CardTitle id="numbering-heading" className="flex flex-wrap items-center gap-2">
                Numbering <Badge variant="warning">Provisional</Badge>
              </CardTitle>
              <CardDescription>
                Numbering is provisional until your Chartered Accountant confirms it; it applies to numbers given from
                now on. A number is given when a voucher is posted, one unbroken series for each voucher type in each
                financial year.
              </CardDescription>
            </CardHeader>
            <CardContent className="divide-y">
              {numbering.formats.map((f) => (
                <NumberingRow
                  key={f.type}
                  companyId={companyId}
                  type={f.type}
                  label={VOUCHER_TYPE_LABELS[f.type]}
                  prefix={f.prefix}
                  minDigits={f.minDigits}
                />
              ))}
            </CardContent>
          </Card>
        </section>
      ) : null}
    </div>
  );
}
