import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TableWrap, TBody, Td, Th, THead } from "@/components/ui/table";
import { getVerifiedUser } from "@/lib/auth/session.next.server";
import { getCompanyOverview } from "@/modules/companies";
import { CompanyNav } from "../_components/company-nav";
import { ProfileForm } from "./profile-form";

export const metadata: Metadata = { title: "Company" };

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** Membership status as a labelled badge (the word is always shown; colour only reinforces it). */
function StatusBadge({ status }: { status: string }) {
  const variant =
    status === "active" ? "success" : status === "invited" ? "info" : status === "suspended" ? "warning" : "neutral";
  return (
    <Badge variant={variant} className="capitalize">
      {status}
    </Badge>
  );
}

/** One label/value pair of the profile (`div` groups inside `dl` are valid HTML). */
function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-muted-foreground text-xs font-medium tracking-wide uppercase">{label}</dt>
      <dd className="mt-1 text-sm font-medium break-words">{children}</dd>
    </div>
  );
}

/**
 * `companyId` comes from the URL: a SELECTION HINT only (D-006, tenant-input review TIR-001). The membership is
 * verified in the database before anything is read; a company that does not exist and one the user may not open
 * both end in the same `notFound()` (SD-12).
 */
export default async function CompanyPage({ params }: { params: Promise<{ companyId: string }> }) {
  const user = await getVerifiedUser();
  if (!user) redirect("/login");
  const { companyId } = await params;
  const overview = await getCompanyOverview(user, companyId);
  if (!overview) notFound();
  const { profile, members, permissions } = overview;

  return (
    <div className="space-y-8">
      <div className="space-y-5">
        <PageHeader
          back={{ href: "/companies", label: "All companies" }}
          title={profile.name}
          description={profile.legalName ?? undefined}
        />
        <CompanyNav companyId={profile.id} permissions={permissions} current="" />
      </div>

      <section aria-labelledby="profile-heading">
        <Card>
          <CardHeader>
            <CardTitle id="profile-heading">Company profile</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
              <Detail label="Currency">{profile.baseCurrency}</Detail>
              <Detail label="Financial year starts">{MONTHS[profile.fyStartMonth - 1] ?? profile.fyStartMonth}</Detail>
              <Detail label="Books begin">{profile.booksBeginDate ?? "Not set"}</Detail>
              <Detail label="Status">
                {profile.isActive ? <Badge variant="success">Active</Badge> : <Badge variant="neutral">Inactive</Badge>}
              </Detail>
            </dl>
          </CardContent>
        </Card>
      </section>

      {permissions.includes("company.update") ? (
        <section aria-labelledby="edit-heading">
          <Card>
            <CardHeader>
              <CardTitle id="edit-heading">Edit profile</CardTitle>
              <CardDescription>Change the names shown for this company.</CardDescription>
            </CardHeader>
            <CardContent>
              <ProfileForm companyId={profile.id} name={profile.name} legalName={profile.legalName ?? ""} />
            </CardContent>
          </Card>
        </section>
      ) : null}

      {members ? (
        <section aria-labelledby="members-heading" className="space-y-3">
          <h2 id="members-heading" className="text-base font-semibold">
            Members
          </h2>
          <TableWrap>
            <Table aria-labelledby="members-heading">
              <THead>
                <tr>
                  <Th>Name</Th>
                  <Th>E-mail</Th>
                  <Th>Role</Th>
                  <Th>Status</Th>
                </tr>
              </THead>
              <TBody>
                {members.map((m) => (
                  <tr key={m.membershipId}>
                    <Td className="font-medium">{m.fullName ?? "—"}</Td>
                    <Td className="text-muted-foreground">{m.email}</Td>
                    <Td>{m.role ? <Badge variant="neutral">{m.role}</Badge> : "—"}</Td>
                    <Td>
                      <StatusBadge status={m.status} />
                    </Td>
                  </tr>
                ))}
              </TBody>
            </Table>
          </TableWrap>
        </section>
      ) : null}
    </div>
  );
}
