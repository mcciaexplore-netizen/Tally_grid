import Link from "next/link";
import type { Permission } from "@/lib/permissions";

/** Section links, shown only for what the signed-in user may open. Hiding a link is convenience, not security: each
 *  page re-checks the permission on the server and the database re-checks every write. */
const SECTIONS: { href: string; label: string; needs: Permission }[] = [
  { href: "", label: "Overview", needs: "company.view" },
  { href: "/members", label: "Members", needs: "members.view" },
  { href: "/roles", label: "Roles", needs: "roles.view" },
  { href: "/financial-years", label: "Financial years", needs: "fy.view" },
  { href: "/audit", label: "Audit log", needs: "audit.view" },
];

export function CompanyNav({
  companyId,
  permissions,
  current,
}: {
  companyId: string;
  permissions: readonly Permission[];
  current: "" | "/members" | "/roles" | "/financial-years" | "/audit";
}) {
  return (
    <nav aria-label="Company sections">
      <ul className="flex flex-wrap gap-x-4 gap-y-1 border-b pb-2 text-sm">
        {SECTIONS.filter((s) => permissions.includes(s.needs)).map((s) => (
          <li key={s.href}>
            <Link
              href={`/companies/${companyId}${s.href}`}
              aria-current={s.href === current ? "page" : undefined}
              className={s.href === current ? "font-semibold underline underline-offset-4" : "hover:underline"}
            >
              {s.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
