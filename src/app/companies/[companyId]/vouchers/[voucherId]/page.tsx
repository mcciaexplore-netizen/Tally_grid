import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { getVerifiedUser } from "@/lib/auth/session.next.server";
import {
  getVoucher,
  getVoucherFormData,
  GUIDANCE_NOTE,
  isVoucherNotice,
  numberLabel,
  todayInIndia,
  TYPE_GUIDANCE,
  VOUCHER_TYPE_LABELS,
  type VoucherDetail,
  type VoucherNotice,
} from "@/modules/vouchers";
import { CompanyNav } from "../../../_components/company-nav";
import { PostDraftButton, ReplacementButton, ReverseForm } from "../detail-actions";
import { lineFromSaved } from "../entry-model";
import { one } from "../format";
import { VoucherForm } from "../voucher-form";
import { Chain, LinesTable, VoucherOverview } from "../voucher-view";

export const metadata: Metadata = { title: "Voucher" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** What a page shows after an action sent the person here: fixed words and the facts of the voucher, never URL text. */
function noticeText(notice: VoucherNotice, voucher: VoucherDetail, base: string): ReactNode {
  switch (notice) {
    case "saved":
      return "Draft saved. Keep editing it, or post it when it is ready.";
    case "posted":
      return `Posted as ${numberLabel(voucher.number)}. It is now part of your books and can no longer be edited; a mistake is corrected by reversing it.`;
    case "reversed":
      return (
        <>
          Voucher reversed.
          {voucher.reversedBy ? (
            <>
              {" "}
              The reversal is{" "}
              <Link className="font-medium underline underline-offset-4" href={`${base}/${voucher.reversedBy.id}`}>
                voucher {numberLabel(voucher.reversedBy.number)}
              </Link>
              .
            </>
          ) : null}{" "}
          The original is kept unchanged.
        </>
      );
    case "replacement":
      return "Replacement draft created from the reversed voucher. Fix what was wrong, then post it.";
    default:
      return null;
  }
}

/**
 * One voucher. `companyId` and `voucherId` are a SELECTION HINT and a TARGET (tenant-input reviews TIR-002 / TIR-004):
 * membership and `vouchers.view` are verified in the database, which resolves the voucher inside the verified company
 * (anything else is the same generic 404). A DRAFT opens in the entry form; a POSTED voucher is read-only and has no
 * edit control at all: the only way to correct it is to reverse it and post a replacement.
 */
export default async function VoucherPage({
  params,
  searchParams,
}: {
  params: Promise<{ companyId: string; voucherId: string }>;
  searchParams: Promise<{ notice?: string | string[] }>;
}) {
  const user = await getVerifiedUser();
  if (!user) redirect("/login");
  const { companyId, voucherId } = await params;
  if (!UUID.test(voucherId)) notFound();
  const noticeParam = one((await searchParams).notice);
  const view = await getVoucher(user, companyId, voucherId);
  if (!view) notFound();
  const { voucher, permissions } = view;
  const canCreate = permissions.includes("vouchers.create");
  const canPost = permissions.includes("vouchers.post");
  const canReverse = permissions.includes("vouchers.reverse");
  const base = `/companies/${companyId}/vouchers`;
  const typeLabel = VOUCHER_TYPE_LABELS[voucher.type];
  const form = voucher.status === "draft" && canCreate ? await getVoucherFormData(user, companyId) : null;

  const title =
    voucher.status === "posted"
      ? `${typeLabel} voucher ${numberLabel(voucher.number)}`
      : voucher.status === "discarded"
        ? `${typeLabel} draft (discarded)`
        : `${typeLabel} draft`;
  const description =
    voucher.status === "posted"
      ? "Posted vouchers are never edited. To correct one, reverse it and post a replacement; the original and its history are kept."
      : voucher.status === "discarded"
        ? "This draft was discarded. It never reached your books."
        : "A draft is not part of your books until it is posted. You can change it freely until then.";
  const notice = isVoucherNotice(noticeParam) ? noticeText(noticeParam, voucher, base) : null;
  const reversible = voucher.status === "posted" && !voucher.reversedBy && !voucher.reverses;

  return (
    <div className="space-y-6">
      <div className="space-y-5">
        <PageHeader title={title} back={{ href: base, label: "Back to vouchers" }} description={description} />
        <CompanyNav companyId={companyId} permissions={permissions} current="/vouchers" />
      </div>

      {notice ? (
        <Alert variant="success" role="status">
          {notice}
        </Alert>
      ) : null}

      {voucher.status === "draft" && voucher.replaces ? (
        <Alert variant="info">
          This draft replaces{" "}
          <Link className="font-medium underline underline-offset-4" href={`${base}/${voucher.replaces.id}`}>
            voucher {numberLabel(voucher.replaces.number)}
          </Link>
          , which has been reversed. Posting it completes the correction.
        </Alert>
      ) : null}

      {form ? (
        <VoucherForm
          companyId={companyId}
          voucherId={voucher.id}
          type={voucher.type}
          typeLabel={typeLabel}
          guidance={{ ...TYPE_GUIDANCE[voucher.type], note: GUIDANCE_NOTE }}
          initial={{
            date: voucher.date,
            narration: voucher.narration ?? "",
            lines: voucher.lines.map((l, i) => lineFromSaved(`line-${i}`, l)),
          }}
          ledgers={form.ledgers}
          years={form.years}
          canPost={canPost}
        />
      ) : (
        <>
          <VoucherOverview voucher={voucher} />
          <section aria-labelledby="lines-heading" className="space-y-2">
            <h2 id="lines-heading" className="text-base font-semibold">
              Lines
            </h2>
            <LinesTable voucher={voucher} />
          </section>
        </>
      )}

      {voucher.status === "draft" && !form && canPost ? (
        <section aria-labelledby="post-heading" className="space-y-2">
          <h2 id="post-heading" className="text-base font-semibold">
            Post this draft
          </h2>
          <p className="text-muted-foreground text-sm">
            Posting gives the voucher its number and adds it to your books. It must balance and fall in an open
            financial year.
          </p>
          <PostDraftButton companyId={companyId} voucherId={voucher.id} />
        </section>
      ) : null}

      <Chain voucher={voucher} base={base} />

      {reversible && canReverse ? (
        <section aria-labelledby="reverse-heading">
          <Card>
            <CardHeader>
              <CardTitle id="reverse-heading">Reverse this voucher</CardTitle>
              <CardDescription>
                A posted voucher is never edited. Reversing posts a new voucher on the date below with every debit and
                credit swapped, and keeps this one unchanged. A reversal cannot itself be reversed; correct a mistake
                with a replacement.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ReverseForm companyId={companyId} voucherId={voucher.id} today={todayInIndia()} />
            </CardContent>
          </Card>
        </section>
      ) : null}

      {voucher.status === "posted" && voucher.reverses ? (
        <Alert variant="info">
          This voucher is itself a reversal, so it cannot be reversed or edited. To correct the original, use its page.
        </Alert>
      ) : null}

      {voucher.status === "posted" && voucher.reversedBy && !voucher.replacedBy && canCreate ? (
        <section aria-labelledby="replace-heading">
          <Card>
            <CardHeader>
              <CardTitle id="replace-heading">Correct it with a replacement</CardTitle>
              <CardDescription>
                This voucher has been reversed. Create a draft pre-filled with its lines, fix what was wrong, then post
                it.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ReplacementButton companyId={companyId} voucherId={voucher.id} />
            </CardContent>
          </Card>
        </section>
      ) : null}
    </div>
  );
}
