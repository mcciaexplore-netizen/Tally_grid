import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { getVerifiedUser } from "@/lib/auth/session.next.server";
import { NewCompanyForm } from "./new-company-form";

export const metadata: Metadata = { title: "New company" };

export default async function NewCompanyPage() {
  const user = await getVerifiedUser();
  if (!user) redirect("/login");
  return (
    <div className="space-y-6">
      <PageHeader
        back={{ href: "/companies", label: "All companies" }}
        title="New company"
        description={
          <>
            You become the company&apos;s Owner. Accounting set-up (account groups, ledgers, opening balances, voucher
            numbering) is not available yet.
          </>
        }
      />
      <Card className="max-w-2xl">
        <CardHeader>
          <CardTitle>Company details</CardTitle>
          <CardDescription>You can change the names later from the company overview.</CardDescription>
        </CardHeader>
        <CardContent>
          <NewCompanyForm />
        </CardContent>
      </Card>
    </div>
  );
}
