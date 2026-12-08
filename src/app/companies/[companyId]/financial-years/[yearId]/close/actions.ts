"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getVerifiedUser } from "@/lib/auth/session.next.server";
import { setFinancialYearStatus } from "@/modules/financial-years";
import { getYearEndView } from "@/modules/reports";
import type { FormState } from "../../../../_components/form-ui";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/* tenant-input review TIR-003 / TIR-004: `companyId` is a bound selection hint (verified by withTenant) and `yearId` names
 * the TARGET year; both are bound from the route, never read from the form. The checklist is evaluated AGAIN here on the
 * server (the disabled button is a convenience, not a control), and the existing lock function (`fy.manage`, enforced in
 * the database) does the locking. Nothing is posted: balances carry forward without a closing entry (Q-005). */
export async function lockYearAction(companyId: string, yearId: string): Promise<FormState> {
  const user = await getVerifiedUser();
  if (!user) redirect("/login");
  const view = await getYearEndView(user, companyId, yearId);
  if (!view) return { error: "That financial year was not found." };
  if (view.year.status === "locked") return { error: "This year is already locked." };
  if (!view.canLock) return { error: "Every check above must be done before this year can be locked." };
  const result = await setFinancialYearStatus(user, companyId, yearId, "locked", "");
  if (!result.ok) return { error: result.error };
  if (UUID.test(companyId) && UUID.test(yearId)) {
    const base = `/companies/${companyId.toLowerCase()}/financial-years`;
    revalidatePath(base);
    revalidatePath(`${base}/${yearId.toLowerCase()}/close`);
  }
  return { error: null, message: "Financial year locked." };
}
