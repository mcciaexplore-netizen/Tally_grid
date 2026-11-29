import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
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
      <div className="space-y-1">
        <Link href="/companies" className="text-muted-foreground text-xs underline underline-offset-4">
          All companies
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">{profile.name}</h1>
        {profile.legalName ? <p className="text-muted-foreground text-sm">{profile.legalName}</p> : null}
      </div>
      <CompanyNav companyId={profile.id} permissions={permissions} current="" />

      <section aria-labelledby="profile-heading" className="space-y-3">
        <h2 id="profile-heading" className="text-lg font-medium">
          Company profile
        </h2>
        <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2 text-sm">
          <dt className="text-muted-foreground">Currency</dt>
          <dd>{profile.baseCurrency}</dd>
          <dt className="text-muted-foreground">Financial year starts</dt>
          <dd>{MONTHS[profile.fyStartMonth - 1] ?? profile.fyStartMonth}</dd>
          <dt className="text-muted-foreground">Books begin</dt>
          <dd>{profile.booksBeginDate ?? "Not set"}</dd>
          <dt className="text-muted-foreground">Status</dt>
          <dd>{profile.isActive ? "Active" : "Inactive"}</dd>
        </dl>
      </section>

      {permissions.includes("company.update") ? (
        <section aria-labelledby="edit-heading" className="space-y-3">
          <h2 id="edit-heading" className="text-lg font-medium">
            Edit profile
          </h2>
          <ProfileForm companyId={profile.id} name={profile.name} legalName={profile.legalName ?? ""} />
        </section>
      ) : null}

      {members ? (
        <section aria-labelledby="members-heading" className="space-y-3">
          <h2 id="members-heading" className="text-lg font-medium">
            Members
          </h2>
          <div className="relative overflow-x-auto rounded-md border">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted text-xs uppercase">
                <tr>
                  <th scope="col" className="px-4 py-2">
                    Name
                  </th>
                  <th scope="col" className="px-4 py-2">
                    E-mail
                  </th>
                  <th scope="col" className="px-4 py-2">
                    Role
                  </th>
                  <th scope="col" className="px-4 py-2">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {members.map((m) => (
                  <tr key={m.membershipId}>
                    <td className="px-4 py-2">{m.fullName ?? "—"}</td>
                    <td className="px-4 py-2">{m.email}</td>
                    <td className="px-4 py-2">{m.role ?? "—"}</td>
                    <td className="px-4 py-2 capitalize">{m.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}
