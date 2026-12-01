import { unstable_rethrow } from "next/navigation";
import type { ReactNode } from "react";
import { companyDestinations, PaletteDestinations, type Destination } from "@/components/command-palette";
import { getVerifiedUser } from "@/lib/auth/session.next.server";
import { readInCompany } from "@/lib/tenant.server";

/**
 * The "Go to" palette's company destinations, for the member that is signed in right now.
 *
 * `companyIdHint` comes from the URL and is only a SELECTION HINT (reviewed and registered as TIR-005 in docs/tenant-input-reviews.md): `readInCompany` →
 * `withTenant` verifies an ACTIVE membership in the database before the permissions are read. A missing company, a
 * non-member, a suspended member or a malformed id all give the same empty list (nothing revealed, nothing thrown).
 * The list only decides which shortcuts are OFFERED; every page re-checks membership and permission itself, and the
 * database re-checks every write.
 */
async function loadDestinations(companyIdHint: string): Promise<Destination[]> {
  try {
    const user = await getVerifiedUser();
    if (!user) return [];
    const permissions = await readInCompany(user, companyIdHint, null, async (ctx) => [...ctx.permissions]);
    return permissions ? companyDestinations(companyIdHint, permissions) : [];
  } catch (error) {
    unstable_rethrow(error); // Next.js control flow (e.g. the page's own redirect to two-step verification) passes through
    return []; // anything else: the page still renders and decides for itself
  }
}

/**
 * Wraps every page of a company. It renders exactly what the page renders; the only addition is registering the
 * company's destinations with the "Go to" palette (mounted in the root layout) while the user is inside the company.
 */
export default async function CompanyLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ companyId: string }>;
}) {
  const { companyId } = await params;
  const items = await loadDestinations(companyId);
  return (
    <>
      {items.length > 0 ? <PaletteDestinations source={`company:${companyId}`} items={items} /> : null}
      {children}
    </>
  );
}
