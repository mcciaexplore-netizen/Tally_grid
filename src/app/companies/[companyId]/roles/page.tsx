import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getVerifiedUser } from "@/lib/auth/session.next.server";
import { PERMISSION_LABELS } from "@/lib/permissions";
import { getRolesView } from "@/modules/members";
import { CompanyNav } from "../../_components/company-nav";
import { RoleForm } from "./role-form";

export const metadata: Metadata = { title: "Roles" };

/** `companyId` is a SELECTION HINT (tenant-input review TIR-002); membership and `roles.view` are verified in the database. */
export default async function RolesPage({ params }: { params: Promise<{ companyId: string }> }) {
  const user = await getVerifiedUser();
  if (!user) redirect("/login");
  const { companyId } = await params;
  const view = await getRolesView(user, companyId);
  if (!view) notFound();
  const canManage = view.permissions.includes("roles.manage");

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <Link href={`/companies/${companyId}`} className="text-muted-foreground text-xs underline underline-offset-4">
          Back to the company
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">Roles and permissions</h1>
        <p className="text-muted-foreground text-sm">
          System roles are fixed. The permissions they hold are provisional defaults chosen by the product team, not
          accounting rules, and will grow as features are added.
        </p>
      </div>
      <CompanyNav companyId={companyId} permissions={view.permissions} current="/roles" />

      <section aria-labelledby="roles-heading" className="space-y-3">
        <h2 id="roles-heading" className="text-lg font-medium">
          Roles
        </h2>
        <ul className="space-y-3" aria-label="Roles">
          {view.roles.map((r) => (
            <li key={r.id} className="space-y-2 rounded-md border p-4">
              <p className="text-sm font-medium">
                {r.name}{" "}
                <span className="text-muted-foreground text-xs font-normal">
                  {r.isSystem ? "system role" : "custom role"} · {r.members} member{r.members === 1 ? "" : "s"}
                </span>
              </p>
              <ul className="text-muted-foreground list-disc pl-5 text-xs">
                {r.permissions.length === 0 ? <li>No permissions</li> : null}
                {r.permissions.map((p) => (
                  <li key={p}>{PERMISSION_LABELS[p]}</li>
                ))}
              </ul>
              {canManage && !r.isSystem ? (
                <details>
                  <summary className="cursor-pointer text-sm underline underline-offset-4">Edit {r.name}</summary>
                  <div className="pt-3">
                    <RoleForm
                      companyId={companyId}
                      roleId={r.id}
                      name={r.name}
                      selected={r.permissions}
                      offered={view.permissions}
                    />
                  </div>
                </details>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      {canManage ? (
        <section aria-labelledby="new-role-heading" className="space-y-3">
          <h2 id="new-role-heading" className="text-lg font-medium">
            Create a custom role
          </h2>
          <p className="text-muted-foreground text-sm">
            A role can only hold permissions you hold yourself, so nobody can grant more than they have.
          </p>
          <RoleForm companyId={companyId} name="" selected={[]} offered={view.permissions} />
        </section>
      ) : null}
    </div>
  );
}
