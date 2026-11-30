import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TableWrap, TBody, Td, Th, THead } from "@/components/ui/table";
import { getVerifiedUser } from "@/lib/auth/session.next.server";
import { listPendingInvitations } from "@/modules/invitations";
import { getMembersView } from "@/modules/members";
import { CompanyNav } from "../../_components/company-nav";
import { InviteForm, RevokeButton, RoleSelect, StatusButton } from "./member-controls";

export const metadata: Metadata = { title: "Members" };

/** Membership status as a labelled badge (the word is always shown; colour only reinforces it). */
function StatusBadge({ status }: { status: string }) {
  const variant =
    status === "active" ? "success" : status === "invited" ? "info" : status === "suspended" ? "warning" : "neutral";
  return (
    <Badge variant={variant} className="capitalize">
      {status}
    </Badge>
  );
}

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
      <div className="space-y-5">
        <PageHeader
          back={{ href: `/companies/${companyId}`, label: "Back to the company" }}
          title="Members"
          description="The people who can open this company, and the role that decides what each of them can do."
        />
        <CompanyNav companyId={companyId} permissions={view.permissions} current="/members" />
      </div>

      <section aria-labelledby="members-heading" className="space-y-3">
        <h2 id="members-heading" className="text-base font-semibold">
          People with access
        </h2>
        <TableWrap>
          <Table aria-labelledby="members-heading">
            <THead>
              <tr>
                <Th>Name</Th>
                <Th>E-mail</Th>
                <Th>Role</Th>
                <Th>Status</Th>
                {canManage ? <Th>Actions</Th> : null}
              </tr>
            </THead>
            <TBody>
              {view.members.map((m) => {
                const isSelf = m.userId === view.currentUserId;
                const label = m.fullName ?? m.email;
                const currentRoleId = view.roles.find((r) => r.name === m.role)?.id ?? null;
                return (
                  <tr key={m.membershipId}>
                    <Td className="font-medium">
                      {m.fullName ?? "—"}
                      {isSelf ? (
                        <Badge variant="neutral" className="ml-2 align-middle">
                          You
                        </Badge>
                      ) : null}
                    </Td>
                    <Td className="text-muted-foreground">{m.email}</Td>
                    <Td>{m.role ? <Badge variant="neutral">{m.role}</Badge> : "—"}</Td>
                    <Td>
                      <StatusBadge status={m.status} />
                    </Td>
                    {canManage ? (
                      <Td>
                        {isSelf || m.status === "invited" ? (
                          <span className="text-muted-foreground text-xs">
                            {isSelf ? "You cannot change your own membership" : "Becomes active when accepted"}
                          </span>
                        ) : (
                          <div className="flex min-w-60 flex-col gap-2">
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
                          </div>
                        )}
                      </Td>
                    ) : null}
                  </tr>
                );
              })}
            </TBody>
          </Table>
        </TableWrap>
      </section>

      {canInvite ? (
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <section aria-labelledby="invite-heading">
            <Card>
              <CardHeader>
                <CardTitle id="invite-heading">Invite someone</CardTitle>
                <CardDescription>
                  E-mail delivery is not enabled in this installation: you will get a one-time link to send yourself.
                  The invited person needs an existing, verified account and must sign in with the invited e-mail
                  address.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <InviteForm companyId={companyId} roles={assignable.map((r) => ({ id: r.id, name: r.name }))} />
              </CardContent>
            </Card>
          </section>

          <section aria-labelledby="pending-heading">
            <Card>
              <CardHeader className="pb-5">
                <CardTitle id="pending-heading">Pending invitations</CardTitle>
              </CardHeader>
              {invitations.length === 0 ? (
                <p className="text-muted-foreground border-t px-5 py-5 text-sm sm:px-6">No pending invitations.</p>
              ) : (
                <ul className="divide-y border-t" aria-label="Pending invitations">
                  {invitations.map((i) => (
                    <li
                      key={i.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-sm sm:px-6"
                    >
                      <span className="min-w-0 space-y-1.5">
                        <span className="block font-medium break-all">{i.email}</span>
                        <span className="text-muted-foreground flex flex-wrap items-center gap-2 text-xs">
                          <Badge variant="neutral">{i.roleName}</Badge>
                          <Badge variant={i.expired ? "warning" : "info"}>{i.expired ? "Expired" : "Pending"}</Badge>
                          {i.expired ? null : <span>expires {i.expiresAt}</span>}
                        </span>
                      </span>
                      <RevokeButton companyId={companyId} invitationId={i.id} email={i.email} />
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </section>
        </div>
      ) : null}
    </div>
  );
}
