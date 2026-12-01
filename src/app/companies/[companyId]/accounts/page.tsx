import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { getVerifiedUser } from "@/lib/auth/session.next.server";
import { buildTree, flattenTree, getChartView, groupPaths, NATURE_LABELS, NATURES } from "@/modules/accounts";
import { CompanyNav } from "../../_components/company-nav";
import { ChartProvider } from "./chart-context";
import type { GroupOption } from "./chart-model";
import { ChartTree } from "./chart-tree";
import { EmptyChartChoices } from "./empty-chart";
import { TopActions } from "./row-actions";

export const metadata: Metadata = { title: "Chart of accounts" };

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** `companyId` is a SELECTION HINT (tenant-input review TIR-002); membership and `accounts.view` are verified in the database. */
export default async function AccountsPage({ params }: { params: Promise<{ companyId: string }> }) {
  const user = await getVerifiedUser();
  if (!user) redirect("/login");
  const { companyId } = await params;
  const view = await getChartView(user, companyId);
  if (!view) notFound();
  const canManage = view.permissions.includes("accounts.manage");

  const roots = buildTree(view.groups, view.ledgers);
  const paths = groupPaths(view.groups);
  // Every group in tree order, with its path as the label, for the forms' group pickers (passed once, not per row).
  const options: GroupOption[] = flattenTree(roots).map((g) => ({
    id: g.id,
    parentId: g.parentId,
    name: g.name,
    nature: g.nature,
    isActive: g.isActive,
    label: paths.get(g.id) ?? g.name,
  }));
  const natures = NATURES.map((value) => ({ value, label: NATURE_LABELS[value] }));
  const isEmpty = view.groups.length === 0;
  const inactive = view.groups.filter((g) => !g.isActive).length + view.ledgers.filter((l) => !l.isActive).length;

  return (
    <div className="space-y-6">
      <div className="space-y-5">
        <PageHeader
          title="Chart of accounts"
          back={{ href: `/companies/${companyId}`, label: "Back to the company" }}
          description="The groups and ledgers your books are organised into. A group can hold ledgers and other groups."
        />
        <CompanyNav companyId={companyId} permissions={view.permissions} current="/accounts" />
      </div>

      <Alert variant="warning" className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Badge variant="warning">Provisional</Badge>
        <span className="min-w-0 flex-1">
          Account groups and ledgers are provisional until your Chartered Accountant confirms them. Opening balances are
          not available yet.
        </span>
      </Alert>

      <ChartProvider groups={options} natures={natures}>
        {isEmpty ? (
          <section aria-labelledby="chart-heading" className="space-y-3">
            <h2 id="chart-heading" className="sr-only">
              Groups and ledgers
            </h2>
            {canManage ? (
              <EmptyState title="Your chart of accounts is empty." action={<EmptyChartChoices companyId={companyId} />}>
                Choose how to begin. You can rename, move or deactivate anything later.
              </EmptyState>
            ) : (
              <EmptyState title="The chart of accounts is empty.">
                Someone with permission to manage accounts needs to set it up.
              </EmptyState>
            )}
          </section>
        ) : (
          <section aria-labelledby="chart-heading" className="space-y-4">
            <div className="space-y-1">
              <h2 id="chart-heading" className="text-base font-semibold">
                Groups and ledgers
              </h2>
              <p className="text-muted-foreground text-sm">
                {plural(view.groups.length, "group", "groups")} and {plural(view.ledgers.length, "ledger", "ledgers")}
                {inactive > 0 ? `, ${inactive} inactive` : ""}.{" "}
                {canManage
                  ? "Nothing is ever deleted: deactivate what you no longer use."
                  : "You can view the chart; changing it needs permission to manage accounts."}
              </p>
            </div>
            {canManage ? <TopActions companyId={companyId} /> : null}
            <Card>
              <ChartTree roots={roots} companyId={companyId} canManage={canManage} />
            </Card>
          </section>
        )}
      </ChartProvider>
    </div>
  );
}
