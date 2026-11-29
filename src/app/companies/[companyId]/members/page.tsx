import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getVerifiedUser } from "@/lib/auth/session.next.server";
import { listPendingInvitations } from "@/modules/invitations";
import { getMembersView } from "@/modules/members";
import { CompanyNav } from "../../_components/company-nav";
import { InviteForm, RevokeButton, RoleSelect, StatusButton } from "./member-controls";

export const metadata: Metadata = { title: "Members" };

/**
 * `companyId` is a SELECTION HINT (tenant-input review TIR-002): the membership and `members.view` are verified in
 * the database before anything is read; a missing company, a non-member and a missing permission are the same 404.
 */
export default async function MembersPage({ params }: { params: Promise<{ companyId: string }> }) {
  const user = await getVerifiedUser();
  if (!user) redirect("/login");
  const { companyId } = await params;
  const view = await getMembersView(user, companyId);
  if (!view) notFound();
  const canManage = view.permissions.includes("members.manage");
  const canInvite = view.permissions.includes("members.invite");
  const invitations = canInvite ? ((await listPendingInvitations(user, companyId)) ?? []) : [];
  // Offer only roles whose permissions the viewer holds (the database refuses the rest; this just avoids dead options).
  const assignable = view.roles.filter((r) => r.permissions.every((p) => view.permissions.includes(p)));

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <Link href={`/companies/${companyId}`} className="text-muted-foreground text-xs underline underline-offset-4">
          Back to the company
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight">Members</h1>
      </div>
      <CompanyNav companyId={companyId} permissions={view.permissions} current="/members" />

      <section aria-labelledby="members-heading" className="space-y-3">
        <h2 id="members-heading" className="text-lg font-medium">
          People with access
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
                {canManage ? (
                  <th scope="col" className="px-4 py-2">
                    Actions
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody className="divide-y">
              {view.members.map((m) => {
                const isSelf = m.userId === view.currentUserId;
                const label = m.fullName ?? m.email;
                const currentRoleId = view.roles.find((r) => r.name === m.role)?.id ?? null;
                return (
                  <tr key={m.membershipId}>
                    <td className="px-4 py-2">{m.fullName ?? "—"}</td>
                    <td className="px-4 py-2">{m.email}</td>
                    <td className="px-4 py-2">{m.role ?? "—"}</td>
                    <td className="px-4 py-2 capitalize">{m.status}</td>
                    {canManage ? (
                      <td className="space-y-2 px-4 py-2">
                        {isSelf || m.status === "invited" ? (
                          <span className="text-muted-foreground text-xs">
                            {isSelf ? "You cannot change your own membership" : "Becomes active when accepted"}
                          </span>
                        ) : (
                          <>
                            <RoleSelect
                              companyId={companyId}
                              memberUserId={m.userId}
                              currentRoleId={currentRoleId}
                              roles={assignable.map((r) => ({ id: r.id, name: r.name }))}
                              memberLabel={label}
                            />
                            <StatusButton
                              companyId={companyId}
                              memberUserId={m.userId}
                              to={m.status === "suspended" ? "active" : "suspended"}
                              memberLabel={label}
                            />
                          </>
                        )}
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {canInvite ? (
        <>
          <section aria-labelledby="invite-heading" className="space-y-3">
            <h2 id="invite-heading" className="text-lg font-medium">
              Invite someone
            </h2>
            <p className="text-muted-foreground text-sm">
              E-mail delivery is not enabled in this installation: you will get a one-time link to send yourself. The
              invited person needs an existing, verified account and must sign in with the invited e-mail address.
            </p>
            <InviteForm companyId={companyId} roles={assignable.map((r) => ({ id: r.id, name: r.name }))} />
          </section>

          <section aria-labelledby="pending-heading" className="space-y-3">
            <h2 id="pending-heading" className="text-lg font-medium">
              Pending invitations
            </h2>
            {invitations.length === 0 ? (
              <p className="text-muted-foreground text-sm">No pending invitations.</p>
            ) : (
              <ul className="divide-y rounded-md border" aria-label="Pending invitations">
                {invitations.map((i) => (
                  <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                    <span>
                      <span className="block font-medium">{i.email}</span>
                      <span className="text-muted-foreground block text-xs">
                        {i.roleName} · {i.expired ? "expired" : `expires ${i.expiresAt}`}
                      </span>
                    </span>
                    <RevokeButton companyId={companyId} invitationId={i.id} email={i.email} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
