"use client";

import { useActionState, useId, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { FormMessages } from "../../_components/form-ui";
import { setGroupActiveAction, setLedgerActiveAction } from "./actions";
import { EditGroupForm, EditLedgerForm, NewGroupForm, NewLedgerForm, type LedgerFields } from "./chart-forms";
import { useChart } from "./chart-context";
import { INITIAL_CHART_FORM } from "./chart-model";

/**
 * The management controls of one row. They are rendered only for people with `accounts.manage` (the page decides), but
 * hiding a button is convenience: every action re-checks the permission on the server and in the database.
 *
 * A row's controls render two siblings into the row's flex-wrap container: the buttons, and a full-width area below
 * them for the open form and any message.
 */

/** The open form of a row: a labelled group of controls on a tinted surface. */
function Panel({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div id={id} role="group" aria-label={label} className="bg-muted/40 rounded-lg border p-4">
      {children}
    </div>
  );
}

function ActiveToggle({
  action,
  id,
  isActive,
  name,
}: {
  action: (formData: FormData) => void;
  id: string;
  isActive: boolean;
  name: string;
}) {
  const verb = isActive ? "Deactivate" : "Re-activate";
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="active" value={String(!isActive)} />
      {/* The visible word is short; the accessible name says what it applies to (and contains the visible word). */}
      <Button type="submit" size="sm" variant="ghost" aria-label={`${verb} ${name}`}>
        {verb}
      </Button>
    </form>
  );
}

type GroupPanel = "subgroup" | "ledger" | "edit" | null;

export function GroupActions({ companyId, groupId }: { companyId: string; groupId: string }) {
  const { groups } = useChart();
  const group = groups.find((g) => g.id === groupId);
  const panelId = useId();
  const [open, setOpen] = useState<GroupPanel>(null);
  const [toggleState, toggleAction] = useActionState(setGroupActiveAction.bind(null, companyId), INITIAL_CHART_FORM);
  if (!group) return null;
  const toggle = (panel: Exclude<GroupPanel, null>) => setOpen((current) => (current === panel ? null : panel));
  const close = () => setOpen(null);
  const button = (panel: Exclude<GroupPanel, null>, text: string, label: string) => (
    <Button
      type="button"
      size="sm"
      variant="outline"
      aria-expanded={open === panel}
      aria-controls={open === panel ? panelId : undefined}
      aria-label={label}
      onClick={() => toggle(panel)}
    >
      {text}
    </Button>
  );
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {group.isActive ? button("subgroup", "Add sub-group", `Add sub-group to ${group.name}`) : null}
        {group.isActive ? button("ledger", "Add ledger", `Add ledger to ${group.name}`) : null}
        {button("edit", "Edit", `Edit ${group.name}`)}
        <ActiveToggle action={toggleAction} id={group.id} isActive={group.isActive} name={group.name} />
      </div>
      {toggleState.error || toggleState.message || open ? (
        <div className="basis-full space-y-3">
          <FormMessages state={toggleState} />
          {open === "subgroup" ? (
            <Panel id={panelId} label={`Add a sub-group to ${group.name}`}>
              <NewGroupForm companyId={companyId} parentId={group.id} onClose={close} />
            </Panel>
          ) : null}
          {open === "ledger" ? (
            <Panel id={panelId} label={`Add a ledger to ${group.name}`}>
              <NewLedgerForm companyId={companyId} defaultGroupId={group.id} onClose={close} />
            </Panel>
          ) : null}
          {open === "edit" ? (
            <Panel id={panelId} label={`Edit ${group.name}`}>
              <EditGroupForm companyId={companyId} groupId={group.id} onClose={close} />
            </Panel>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

export function LedgerActions({
  companyId,
  ledger,
  isActive,
}: {
  companyId: string;
  ledger: LedgerFields;
  isActive: boolean;
}) {
  const panelId = useId();
  const [editing, setEditing] = useState(false);
  const [toggleState, toggleAction] = useActionState(setLedgerActiveAction.bind(null, companyId), INITIAL_CHART_FORM);
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-expanded={editing}
          aria-controls={editing ? panelId : undefined}
          aria-label={`Edit ${ledger.name}`}
          onClick={() => setEditing((v) => !v)}
        >
          Edit
        </Button>
        <ActiveToggle action={toggleAction} id={ledger.id} isActive={isActive} name={ledger.name} />
      </div>
      {toggleState.error || toggleState.message || editing ? (
        <div className="basis-full space-y-3">
          <FormMessages state={toggleState} />
          {editing ? (
            <Panel id={panelId} label={`Edit ${ledger.name}`}>
              <EditLedgerForm companyId={companyId} ledger={ledger} onClose={() => setEditing(false)} />
            </Panel>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

/** Above the tree: add a top-level group, or a ledger into any group. */
export function TopActions({ companyId }: { companyId: string }) {
  const panelId = useId();
  const [open, setOpen] = useState<"group" | "ledger" | null>(null);
  const toggle = (panel: "group" | "ledger") => setOpen((current) => (current === panel ? null : panel));
  const close = () => setOpen(null);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          aria-expanded={open === "group"}
          aria-controls={open === "group" ? panelId : undefined}
          onClick={() => toggle("group")}
        >
          Add a group
        </Button>
        <Button
          type="button"
          variant="outline"
          aria-expanded={open === "ledger"}
          aria-controls={open === "ledger" ? panelId : undefined}
          onClick={() => toggle("ledger")}
        >
          Add a ledger
        </Button>
      </div>
      {open === "group" ? (
        <Panel id={panelId} label="Add a top-level group">
          <NewGroupForm companyId={companyId} parentId={null} onClose={close} />
        </Panel>
      ) : null}
      {open === "ledger" ? (
        <Panel id={panelId} label="Add a ledger">
          <NewLedgerForm companyId={companyId} defaultGroupId={null} onClose={close} />
        </Panel>
      ) : null}
    </div>
  );
}
