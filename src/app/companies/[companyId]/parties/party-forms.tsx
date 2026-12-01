"use client";

import Link from "next/link";
import { useActionState, useId, useState, type ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Field } from "../../_components/form-ui";
import { createPartyAction, markPartyAction, unmarkPartyAction } from "./actions";
import { submitByHand } from "./manual-submit";
import {
  INITIAL_PARTY_FORM,
  type AccountOption,
  type GroupOption,
  type KindValue,
  type PartyFormState,
} from "./party-model";

/*
 * The forms that add a party, mark an existing ledger as one, and take the marker off again. Each is bound to the
 * page's company with `.bind(null, companyId)` (a selection hint, re-verified by the database, tenant-input review
 * TIR-003); no form carries a company, user or role id. The ledger and group a person picks are TARGETS the database
 * resolves inside the verified company (TIR-004). They are shown only to people with `accounts.manage` (the page
 * decides), but hiding a control is convenience: every action re-checks the permission in the database.
 */

const KINDS: { value: KindValue; label: string }[] = [
  { value: "customer", label: "Customer" },
  { value: "supplier", label: "Supplier" },
];

function Panel({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div id={id} role="group" aria-label={label} className="bg-muted/40 rounded-lg border p-4">
      {children}
    </div>
  );
}

function Messages({ state, children }: { state: PartyFormState; children?: ReactNode }) {
  return (
    <>
      {state.error ? (
        <Alert variant="error" role="alert">
          {state.error}
        </Alert>
      ) : null}
      {state.message ? (
        <Alert variant="success" role="status">
          {state.message} {children}
        </Alert>
      ) : null}
    </>
  );
}

/** Customer / Supplier as a radio group: the choice is always visible and never colour alone. */
function KindChoice({
  legend,
  value,
  onChange,
  describedBy,
}: {
  legend: string;
  value: KindValue;
  onChange: (kind: KindValue) => void;
  describedBy?: string;
}) {
  return (
    <fieldset className="space-y-1.5" aria-describedby={describedBy}>
      <legend className="text-sm font-medium">{legend}</legend>
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        {KINDS.map((k) => (
          <label key={k.value} className="inline-flex items-center gap-2 text-sm">
            <input
              type="radio"
              name="kind"
              value={k.value}
              checked={value === k.value}
              onChange={() => onChange(k.value)}
              className="accent-primary focus-visible:ring-ring size-4 outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
            />
            {k.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** A new customer or supplier: a new ledger in the chosen group, marked as a party, in one step. */
export function AddPartyForm({
  companyId,
  groups,
  defaultGroups,
  onClose,
}: {
  companyId: string;
  groups: readonly GroupOption[];
  defaultGroups: Readonly<Record<KindValue, string | null>>;
  onClose: () => void;
}) {
  const uid = useId();
  const [state, formAction, pending] = useActionState(createPartyAction.bind(null, companyId), INITIAL_PARTY_FORM);
  const [kind, setKind] = useState<KindValue>("customer");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [groupId, setGroupId] = useState(defaultGroups.customer ?? "");
  // Until the person chooses a group themselves, changing the type moves the group to that type's usual one.
  const [groupChosen, setGroupChosen] = useState(false);
  // After a success the next party starts empty (type and group stay); a refusal keeps everything typed. Derived while
  // rendering, from the new result, rather than in an effect.
  const [seen, setSeen] = useState(state);
  if (seen !== state) {
    setSeen(state);
    if (state.createdId) {
      setName("");
      setCode("");
      setDescription("");
    }
  }
  function chooseKind(next: KindValue) {
    setKind(next);
    if (!groupChosen) setGroupId(defaultGroups[next] ?? "");
  }
  return (
    <form action={formAction} onSubmit={submitByHand(formAction)} className="space-y-4" noValidate>
      <KindChoice legend="Type" value={kind} onChange={chooseKind} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id={`${uid}-name`} label="Name">
          <Input
            id={`${uid}-name`}
            name="name"
            required
            maxLength={100}
            autoComplete="off"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <Field
          id={`${uid}-code`}
          label="Code (optional)"
          hint="For example C-001: up to 20 letters, digits, dots, dashes or slashes."
        >
          <Input
            id={`${uid}-code`}
            name="code"
            maxLength={20}
            autoComplete="off"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            aria-describedby={`${uid}-code-hint`}
          />
        </Field>
      </div>
      <Field id={`${uid}-description`} label="Description (optional)">
        <Input
          id={`${uid}-description`}
          name="description"
          maxLength={200}
          autoComplete="off"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
      </Field>
      <Field
        id={`${uid}-group`}
        label="Group"
        hint="Where does this belong in your books? Customers usually go under Sundry Debtors and suppliers under Sundry Creditors."
      >
        <Select
          id={`${uid}-group`}
          name="groupId"
          value={groupId}
          onChange={(event) => {
            setGroupId(event.target.value);
            setGroupChosen(true);
          }}
          aria-describedby={`${uid}-group-hint`}
        >
          <option value="">Choose a group…</option>
          {groups.map((g) => (
            <option key={g.id} value={g.id}>
              {g.label}
            </option>
          ))}
        </Select>
      </Field>
      <Messages state={state}>
        {state.createdId ? (
          <Link
            href={`/companies/${companyId}/parties/${state.createdId}`}
            className="font-medium underline underline-offset-4"
          >
            Open it
          </Link>
        ) : null}
      </Messages>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save party"}
        </Button>
        <Button type="button" variant="ghost" onClick={onClose}>
          {state.message ? "Close" : "Cancel"}
        </Button>
      </div>
    </form>
  );
}

/** Turns a ledger that already exists (for example one under Sundry Debtors) into a customer or a supplier. */
export function MarkPartyForm({
  companyId,
  ledgers,
  onClose,
}: {
  companyId: string;
  ledgers: readonly AccountOption[];
  onClose: () => void;
}) {
  const uid = useId();
  const [state, formAction, pending] = useActionState(markPartyAction.bind(null, companyId), INITIAL_PARTY_FORM);
  const [kind, setKind] = useState<KindValue>("customer");
  const [ledgerId, setLedgerId] = useState("");
  const [seen, setSeen] = useState(state);
  if (seen !== state) {
    setSeen(state);
    if (state.message) setLedgerId(""); // marked: that ledger leaves the list, so the next choice starts empty
  }
  return (
    <form action={formAction} onSubmit={submitByHand(formAction)} className="space-y-4" noValidate>
      <Field
        id={`${uid}-ledger`}
        label="Ledger"
        hint="Marking a ledger only adds the label: its balance and postings stay exactly as they are."
      >
        <Select
          id={`${uid}-ledger`}
          name="ledgerId"
          value={ledgerId}
          onChange={(event) => setLedgerId(event.target.value)}
          aria-describedby={`${uid}-ledger-hint`}
        >
          <option value="">Choose a ledger…</option>
          {ledgers.map((l) => (
            <option key={l.id} value={l.id}>
              {l.hint ? `${l.label} (${l.hint})` : l.label}
            </option>
          ))}
        </Select>
      </Field>
      <KindChoice legend="Mark it as" value={kind} onChange={setKind} />
      <Messages state={state} />
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Mark as party"}
        </Button>
        <Button type="button" variant="ghost" onClick={onClose}>
          {state.message ? "Close" : "Cancel"}
        </Button>
      </div>
    </form>
  );
}

/** Above the list: add a party, or mark a ledger you already have. */
export function PartyActions({
  companyId,
  groups,
  defaultGroups,
  ledgers,
}: {
  companyId: string;
  groups: readonly GroupOption[];
  defaultGroups: Readonly<Record<KindValue, string | null>>;
  ledgers: readonly AccountOption[];
}) {
  const panelId = useId();
  const [open, setOpen] = useState<"add" | "mark" | null>(null);
  const toggle = (panel: "add" | "mark") => setOpen((current) => (current === panel ? null : panel));
  const close = () => setOpen(null);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          aria-expanded={open === "add"}
          aria-controls={open === "add" ? panelId : undefined}
          onClick={() => toggle("add")}
        >
          Add party
        </Button>
        <Button
          type="button"
          variant="outline"
          aria-expanded={open === "mark"}
          aria-controls={open === "mark" ? panelId : undefined}
          onClick={() => toggle("mark")}
        >
          Mark an existing ledger as a party
        </Button>
      </div>
      {open === "add" ? (
        <Panel id={panelId} label="Add a party">
          <AddPartyForm companyId={companyId} groups={groups} defaultGroups={defaultGroups} onClose={close} />
        </Panel>
      ) : null}
      {open === "mark" ? (
        <Panel id={panelId} label="Mark an existing ledger as a party">
          <MarkPartyForm companyId={companyId} ledgers={ledgers} onClose={close} />
        </Panel>
      ) : null}
    </div>
  );
}

/** On a party's page: take the marker off. The ledger, its balance and its postings are not touched. */
export function UnmarkPartyForm({ companyId, ledgerId }: { companyId: string; ledgerId: string }) {
  const noteId = useId();
  const [state, formAction, pending] = useActionState(unmarkPartyAction.bind(null, companyId), INITIAL_PARTY_FORM);
  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="ledgerId" value={ledgerId} />
      <p id={noteId} className="text-muted-foreground text-sm">
        This only removes the customer or supplier label. The ledger, its balance and everything posted to it stay
        exactly as they are, and you can mark it again later.
      </p>
      <Messages state={state} />
      <Button type="submit" variant="outline" disabled={pending} aria-describedby={noteId}>
        {pending ? "Saving…" : "Unmark as party"}
      </Button>
    </form>
  );
}
