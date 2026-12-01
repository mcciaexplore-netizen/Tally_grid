import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { NATURE_LABELS, type ChartLedger, type GroupNode } from "@/modules/accounts";
import { GroupActions, LedgerActions } from "./row-actions";

/**
 * The chart as nested lists (Server Component). Native list semantics are used on purpose: a screen reader announces
 * "list, 3 items" and the nesting level without a custom tree widget that would need its own keyboard handling.
 * Each group's inner list is labelled "Inside <group>". The class (Assets, Liabilities, Income, Expenses) and the
 * Inactive state are always shown as words, never colour alone.
 */

function FolderIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      className="text-muted-foreground size-4 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
    >
      <path d="M2.5 5.5a1.5 1.5 0 0 1 1.5-1.5h3.2l1.6 1.8H16a1.5 1.5 0 0 1 1.5 1.5v7.7A1.5 1.5 0 0 1 16 16H4a1.5 1.5 0 0 1-1.5-1.5v-9Z" />
    </svg>
  );
}

function LedgerIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      className="text-muted-foreground size-4 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M5 2.5h7l3.5 3.5v10.5a1 1 0 0 1-1 1h-9.5a1 1 0 0 1-1-1v-13a1 1 0 0 1 1-1Z" />
      <path d="M7.5 10h5M7.5 13h5" />
    </svg>
  );
}

function Row({ icon, main, actions }: { icon: ReactNode; main: ReactNode; actions: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
      <div className="flex min-w-0 grow basis-52 items-start gap-2">
        <span className="mt-1">{icon}</span>
        <div className="min-w-0 flex-1">{main}</div>
      </div>
      {actions}
    </div>
  );
}

function LedgerItem({ ledger, companyId, canManage }: { ledger: ChartLedger; companyId: string; canManage: boolean }) {
  return (
    <li>
      <Row
        icon={<LedgerIcon />}
        main={
          <>
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="sr-only">Ledger: </span>
              <span className={cn("font-medium break-words", !ledger.isActive && "text-muted-foreground")}>
                {ledger.name}
              </span>
              {ledger.code ? (
                <span className="text-muted-foreground font-mono text-xs">
                  <span className="sr-only">Code </span>
                  {ledger.code}
                </span>
              ) : null}
              {ledger.isActive ? null : <Badge variant="warning">Inactive</Badge>}
            </p>
            {ledger.description ? (
              <p className="text-muted-foreground text-sm break-words">{ledger.description}</p>
            ) : null}
          </>
        }
        actions={
          canManage ? (
            <LedgerActions
              companyId={companyId}
              isActive={ledger.isActive}
              ledger={{
                id: ledger.id,
                groupId: ledger.groupId,
                name: ledger.name,
                code: ledger.code,
                description: ledger.description,
              }}
            />
          ) : null
        }
      />
    </li>
  );
}

function GroupItem({
  node,
  companyId,
  canManage,
  top = false,
}: {
  node: GroupNode;
  companyId: string;
  canManage: boolean;
  top?: boolean;
}) {
  const { group } = node;
  const hasContent = node.children.length > 0 || node.ledgers.length > 0;
  return (
    <li className={top ? "px-4 py-1 sm:px-5" : undefined}>
      <Row
        icon={<FolderIcon />}
        main={
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="sr-only">Group: </span>
            <span className={cn("font-semibold break-words", !group.isActive && "text-muted-foreground")}>
              {group.name}
            </span>
            <Badge variant="neutral">{NATURE_LABELS[group.nature]}</Badge>
            {group.isActive ? null : <Badge variant="warning">Inactive</Badge>}
          </p>
        }
        actions={canManage ? <GroupActions companyId={companyId} groupId={group.id} /> : null}
      />
      {hasContent ? (
        <ul aria-label={`Inside ${group.name}`} className="border-border ml-2 border-l pl-3 sm:ml-3 sm:pl-5">
          {node.children.map((child) => (
            <GroupItem key={child.group.id} node={child} companyId={companyId} canManage={canManage} />
          ))}
          {node.ledgers.map((ledger) => (
            <LedgerItem key={ledger.id} ledger={ledger} companyId={companyId} canManage={canManage} />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

export function ChartTree({
  roots,
  companyId,
  canManage,
}: {
  roots: GroupNode[];
  companyId: string;
  canManage: boolean;
}) {
  return (
    <ul aria-label="Groups and ledgers" className="divide-y">
      {roots.map((node) => (
        <GroupItem key={node.group.id} node={node} companyId={companyId} canManage={canManage} top />
      ))}
    </ul>
  );
}
