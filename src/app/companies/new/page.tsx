import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getVerifiedUser } from "@/lib/auth/session.next.server";
import { NewCompanyForm } from "./new-company-form";

export const metadata: Metadata = { title: "New company" };

export default async function NewCompanyPage() {
  const user = await getVerifiedUser();
  if (!user) redirect("/login");
  return (
    <div className="space-y-4">
      <Link href="/companies" className="text-muted-foreground text-xs underline underline-offset-4">
        All companies
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">New company</h1>
      <p className="text-muted-foreground text-sm">
        You become the company&apos;s Owner. Accounting set-up (account groups, ledgers, opening balances, voucher
        numbering) is not available yet.
      </p>
      <NewCompanyForm />
    </div>
  );
}
