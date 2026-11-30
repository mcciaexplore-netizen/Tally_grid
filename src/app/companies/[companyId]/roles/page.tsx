import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TableWrap, TBody, Td, Th, THead } from "@/components/ui/table";
import { getVerifiedUser } from "@/lib/auth/session.next.server";
import { PERMISSIONS, PERMISSION_LABELS } from "@/lib/permissions";
import { getRolesView } from "@/modules/members";
import { CompanyNav } from "../../_components/company-nav";
import { RoleForm } from "./role-form";

export const metadata: Metadata = { title: "Roles" };

/** Tick in the matrix. Decorative: the cell also carries the words "Allowed" / "Not allowed" for screen readers. */
function Check() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      className="text-success mx-auto size-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m4.5 10.5 3.5 3.5 7.5-8" />
    </svg>
  );
}

function memberCount(n: number) {
  return `${n} member${n === 1 ? "" : "s"}`;
}

/** `companyId` is a SELECTION HINT (tenant-input review TIR-002); membership and `roles.view` are verified in the database. */
export default async function RolesPage({ params }: { params: Promise<{ companyId: string }> }) {
  const user = await getVerifiedUser();
  if (!user) redirect("/login");
  const { companyId } = await params;
  const view = await getRolesView(user, companyId);
  if (!view) notFound();
  const canManage = view.permissions.includes("roles.manage");
  const customRoles = view.roles.filter((r) => !r.isSystem);

  return (
    <div className="space-y-8">
      <div className="space-y-5">
        <PageHeader
          back={{ href: `/companies/${companyId}`, label: "Back to the company" }}
          title="Roles and permissions"
          description="System roles are fixed. The permissions they hold are provisional defaults chosen by the product team, not accounting rules, and will grow as features are added."
        />
        <CompanyNav companyId={companyId} permissions={view.permissions} current="/roles" />
      </div>

      <section aria-labelledby="roles-heading" className="space-y-3">
        <div className="space-y-1">
          <h2 id="roles-heading" className="text-base font-semibold">
            Roles
          </h2>
          <p className="text-muted-foreground text-sm">
            Each column is a role. A tick means people with that role can do what the row says.
          </p>
        </div>
        <TableWrap>
          <Table aria-labelledby="roles-heading">
            <THead className="bg-muted">
              <tr>
                <Th className="bg-muted sticky left-0 z-10 border-r">Permission</Th>
                {view.roles.map((r) => (
                  <Th key={r.id} className="text-center align-bottom">
                    <span className="text-foreground block text-sm font-semibold">{r.name}</span>
                    <span className="block font-normal">{r.isSystem ? "System role" : "Custom role"}</span>
                    <span className="block font-normal">{memberCount(r.members)}</span>
                  </Th>
                ))}
              </tr>
            </THead>
            <TBody>
              {PERMISSIONS.map((p) => (
                <tr key={p}>
                  <Th
                    scope="row"
                    className="bg-card text-foreground sticky left-0 z-10 w-40 min-w-40 border-r py-3 font-normal whitespace-normal sm:w-72 sm:min-w-72"
                  >
                    {PERMISSION_LABELS[p]}
                  </Th>
                  {view.roles.map((r) => (
                    <Td key={r.id} className="text-center align-middle">
                      {r.permissions.includes(p) ? (
                        <>
                          <Check />
                          <span className="sr-only">Allowed</span>
                        </>
                      ) : (
                        <>
                          <span aria-hidden="true" className="text-muted-foreground">
                            –
                          </span>
                          <span className="sr-only">Not allowed</span>
                        </>
                      )}
                    </Td>
                  ))}
                </tr>
              ))}
            </TBody>
          </Table>
        </TableWrap>
      </section>

      {canManage && customRoles.length > 0 ? (
        <section aria-labelledby="custom-heading" className="space-y-3">
          <h2 id="custom-heading" className="text-base font-semibold">
            Custom roles
          </h2>
          <ul className="space-y-3" aria-label="Custom roles">
            {customRoles.map((r) => (
              <li key={r.id}>
                <details className="group bg-card rounded-xl border shadow-xs">
                  <summary className="focus-visible:ring-ring flex min-h-12 cursor-pointer list-none items-center gap-3 rounded-xl px-4 py-2 outline-none focus-visible:ring-2 sm:px-5 [&::-webkit-details-marker]:hidden">
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 20 20"
                      className="text-muted-foreground size-4 shrink-0 transition-transform group-open:rotate-90"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="m7.5 4.5 5.5 5.5-5.5 5.5" />
                    </svg>
                    <span className="min-w-0 flex-1 text-sm font-medium break-words">Edit {r.name}</span>
                    <Badge variant="info">custom role</Badge>
                    <span className="text-muted-foreground hidden text-xs sm:inline">{memberCount(r.members)}</span>
                  </summary>
                  <div className="border-t px-4 py-5 sm:px-5">
                    <RoleForm
                      companyId={companyId}
                      roleId={r.id}
                      name={r.name}
                      selected={r.permissions}
                      offered={view.permissions}
                    />
                  </div>
                </details>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {canManage ? (
        <section aria-labelledby="new-role-heading">
          <Card>
            <CardHeader>
              <CardTitle id="new-role-heading">Create a custom role</CardTitle>
              <CardDescription>
                A role can only hold permissions you hold yourself, so nobody can grant more than they have.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <RoleForm companyId={companyId} name="" selected={[]} offered={view.permissions} />
            </CardContent>
          </Card>
        </section>
      ) : null}
    </div>
  );
}
