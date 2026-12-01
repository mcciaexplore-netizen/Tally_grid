import Link from "next/link";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Table, TableWrap, TBody, Td, Th, THead } from "@/components/ui/table";
import {
  numberLabel,
  readableDate,
  readableDateTime,
  VOUCHER_STATUS_LABELS,
  VOUCHER_TYPE_LABELS,
  type VoucherDetail,
} from "@/modules/vouchers";
import { showAmount, showSide } from "./format";
import { VoucherBadges } from "./voucher-badges";

/** The read-only header of a voucher: type, number, date, status, posting time and narration. */
export function VoucherOverview({ voucher }: { voucher: VoucherDetail }) {
  return (
    <dl className="bg-card grid gap-x-8 gap-y-4 rounded-xl border p-5 shadow-xs sm:grid-cols-2 lg:grid-cols-3">
      <Item label="Type">{VOUCHER_TYPE_LABELS[voucher.type]}</Item>
      <Item label="Number">
        {voucher.number ?? (
          <span className="text-muted-foreground">Not numbered yet (numbers are given when a voucher is posted)</span>
        )}
      </Item>
      <Item label="Date">
        <time dateTime={voucher.date}>{readableDate(voucher.date)}</time>
      </Item>
      <Item label="Status">
        <VoucherBadges
          status={voucher.status}
          reversedBy={voucher.reversedBy}
          reverses={voucher.reverses}
          replaces={voucher.replaces}
        />
      </Item>
      {voucher.postedAt ? <Item label="Posted on">{readableDateTime(voucher.postedAt)}</Item> : null}
      <Item label="Narration" wide>
        {voucher.narration ?? <span className="text-muted-foreground">None</span>}
      </Item>
    </dl>
  );
}

function Item({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? "sm:col-span-2 lg:col-span-3" : undefined}>
      <dt className="text-muted-foreground text-xs font-medium">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium break-words">{children}</dd>
    </div>
  );
}

/** The lines of a voucher with Debit and Credit columns and the totals. The ledger is the row header. */
export function LinesTable({ voucher }: { voucher: VoucherDetail }) {
  return (
    <TableWrap>
      <Table>
        <caption className="sr-only">Lines of this voucher with debit and credit amounts</caption>
        <THead>
          <tr>
            <Th>Line</Th>
            <Th>Ledger</Th>
            <Th className="text-right">Debit (₹)</Th>
            <Th className="text-right">Credit (₹)</Th>
            <Th>Narration</Th>
          </tr>
        </THead>
        <TBody>
          {voucher.lines.map((l) => (
            <tr key={l.lineNo}>
              <Td className="text-muted-foreground tabular-nums">{l.lineNo}</Td>
              <Th scope="row" className="py-3 align-top font-medium whitespace-normal">
                {l.ledgerName}
                {!l.ledgerActive ? (
                  <>
                    {" "}
                    <Badge variant="neutral">Inactive ledger</Badge>
                  </>
                ) : null}
              </Th>
              <Td className="text-right whitespace-nowrap tabular-nums">{showSide(l.debit)}</Td>
              <Td className="text-right whitespace-nowrap tabular-nums">{showSide(l.credit)}</Td>
              <Td className="break-words whitespace-normal">
                {l.narration ?? (
                  <span className="text-muted-foreground">
                    <span aria-hidden="true">—</span>
                    <span className="sr-only">None</span>
                  </span>
                )}
              </Td>
            </tr>
          ))}
        </TBody>
        <tfoot className="bg-muted/40 border-t font-semibold">
          <tr>
            <Th scope="row" colSpan={2}>
              Total
            </Th>
            <Td className="text-right whitespace-nowrap tabular-nums">{showAmount(voucher.totalDebit)}</Td>
            <Td className="text-right whitespace-nowrap tabular-nums">{showAmount(voucher.totalCredit)}</Td>
            <Td />
          </tr>
        </tfoot>
      </Table>
    </TableWrap>
  );
}

const linkClass =
  "text-primary rounded-sm font-medium underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** Links to the vouchers this one is tied to: "Reverses 12", "Reversed by 14", "Replaces 12", "Replaced by 15". */
export function Chain({ voucher, base }: { voucher: VoucherDetail; base: string }) {
  const items: { key: string; link: ReactNode; note?: string }[] = [];
  if (voucher.reverses) {
    items.push({
      key: "reverses",
      link: (
        <Link className={linkClass} href={`${base}/${voucher.reverses.id}`}>
          Reverses {numberLabel(voucher.reverses.number)}
        </Link>
      ),
      note: voucher.reverses.reason ? `Reason: ${voucher.reverses.reason}` : undefined,
    });
  }
  if (voucher.reversedBy) {
    items.push({
      key: "reversedBy",
      link: (
        <Link className={linkClass} href={`${base}/${voucher.reversedBy.id}`}>
          Reversed by {numberLabel(voucher.reversedBy.number)}
        </Link>
      ),
      note: voucher.reversedBy.reason ? `Reason: ${voucher.reversedBy.reason}` : undefined,
    });
  }
  if (voucher.replaces) {
    items.push({
      key: "replaces",
      link: (
        <Link className={linkClass} href={`${base}/${voucher.replaces.id}`}>
          Replaces {numberLabel(voucher.replaces.number)}
        </Link>
      ),
    });
  }
  if (voucher.replacedBy) {
    items.push({
      key: "replacedBy",
      link: (
        <Link className={linkClass} href={`${base}/${voucher.replacedBy.id}`}>
          Replaced by {voucher.replacedBy.number ?? "a draft"}
        </Link>
      ),
      note: voucher.replacedBy.status === "draft" ? `${VOUCHER_STATUS_LABELS.draft}: not yet posted` : undefined,
    });
  }
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="chain-heading" className="space-y-2">
      <h2 id="chain-heading" className="text-base font-semibold">
        Related vouchers
      </h2>
      <ul className="bg-card divide-y rounded-xl border text-sm shadow-xs">
        {items.map((item) => (
          <li key={item.key} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-4 py-3">
            {item.link}
            {item.note ? <span className="text-muted-foreground break-words">{item.note}</span> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
