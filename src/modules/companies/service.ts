import "server-only";
import { TenantAccessError } from "@/lib/auth/errors";
import type { VerifiedUser } from "@/lib/auth/verified-user.server";
import { withTenant, withUser } from "@/lib/db";
import {
  getCompanyProfile,
  listCompaniesForCurrentUser,
  listCompanyMembers,
  type CompanyMember,
  type CompanyProfile,
  type CompanySummary,
} from "./repo";

export interface CompanyOverview {
  profile: CompanyProfile;
  members: CompanyMember[];
}

/** The companies the verified user actively belongs to. */
export async function listMyCompanies(user: VerifiedUser): Promise<CompanySummary[]> {
  return withUser(user, (tx) => listCompaniesForCurrentUser(tx));
}

/**
 * Profile and member list of one company, or `null` when the user may not see it.
 *
 * `companyIdHint` comes from the URL and is only a SELECTION HINT (D-006): `withTenant` verifies an active
 * membership in the database before any company data is read. A company that does not exist, one the user does
 * not belong to, and a malformed id are indistinguishable: all return `null` (SD-12).
 */
export async function getCompanyOverview(user: VerifiedUser, companyIdHint: string): Promise<CompanyOverview | null> {
  try {
    return await withTenant(user, companyIdHint, async (tx, ctx) => {
      const profile = await getCompanyProfile(tx, ctx.companyId);
      if (!profile) return null;
      return { profile, members: await listCompanyMembers(tx, ctx.companyId) };
    });
  } catch (error) {
    if (error instanceof TenantAccessError) return null;
    throw error;
  }
}
