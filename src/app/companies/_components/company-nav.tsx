import Link from "next/link";
import type { Permission } from "@/lib/permissions";

/** Section links, shown only for what the signed-in user may open. Hiding a link is convenience, not security: each
 *  page re-checks the permission on the server and the database re-checks every write. */
const SECTIONS: { href: string; label: string; needs: Permission }[] = [
  { href: "", label: "Overview", needs: "company.view" },
  { href: "/members", label: "Members", needs: "members.view" },
  { href: "/roles", label: "Roles", needs: "roles.view" },
  { href: "/financial-years", label: "Financial years", needs: "fy.view" },
  { href: "/accounts", label: "Accounts", needs: "accounts.view" },
  { href: "/parties", label: "Parties", needs: "accounts.view" },
  { href: "/vouchers", label: "Vouchers", needs: "vouchers.view" },
  { href: "/reports", label: "Reports", needs: "vouchers.view" },
  { href: "/audit", label: "Audit log", needs: "audit.view" },
];

/**
 * Tab bar for the company sections. The active tab carries `aria-current="page"` (and a heavier underline, so the
 * state is not colour alone); on narrow screens the bar scrolls sideways inside itself and never widens the page.
 */
export function CompanyNav({
  companyId,
  permissions,
  current,
}: {
  companyId: string;
  permissions: readonly Permission[];
  current:
    "" | "/members" | "/roles" | "/financial-years" | "/accounts" | "/parties" | "/vouchers" | "/reports" | "/audit";
}) {
  return (
    <nav aria-label="Company sections" className="-mx-4 sm:mx-0">
      {/* The baseline is an inset shadow so the active tab's 2px underline sits exactly on it. */}
      <ul className="flex gap-1 overflow-x-auto px-4 shadow-[inset_0_-1px_0_0_var(--border)] [scrollbar-width:thin] sm:px-0">
        {SECTIONS.filter((s) => permissions.includes(s.needs)).map((s) => (
          <li key={s.href} className="shrink-0">
            <Link
              href={`/companies/${companyId}${s.href}`}
              aria-current={s.href === current ? "page" : undefined}
              className="text-muted-foreground hover:text-foreground hover:bg-muted/60 aria-[current=page]:border-primary aria-[current=page]:text-foreground focus-visible:ring-ring inline-flex h-11 items-center rounded-t-md border-b-2 border-transparent px-3 text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-inset aria-[current=page]:font-semibold"
            >
              {s.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
