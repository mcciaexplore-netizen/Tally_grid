"use client";

import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { DataTable, type Column, type SortState } from "@/components/ui/data-table";

/** One audit event as the page hands it over (plain data: this component renders it, the server decided what it may see). */
export interface AuditRow {
  id: string;
  /** "2026-11-30 14:05:09 UTC" */
  at: string;
  /** The first characters of the actor's id, or `null` for the system. */
  actor: string | null;
  entityType: string;
  action: string;
  /** Names of the columns that changed (updates only): never values. */
  changed: string[];
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-11-30 14:05:09 UTC" -> date "30 Nov 2026", time "14:05:09 UTC". Pure string work; anything else is shown as is. */
function readableTime(at: string): { date: string; time: string | null; iso: string | null } {
  const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}:\d{2}:\d{2}) UTC$/.exec(at);
  const month = m ? MONTHS[Number(m[2]) - 1] : undefined;
  if (!m || !month) return { date: at, time: null, iso: null };
  return { date: `${Number(m[3])} ${month} ${m[1]}`, time: `${m[4]} UTC`, iso: `${m[1]}-${m[2]}-${m[3]}T${m[4]}Z` };
}

/** Colour is only a hint: the action word is always printed. */
function actionVariant(action: string): "success" | "info" | "danger" | "neutral" {
  if (action === "insert") return "success";
  if (action === "update") return "info";
  if (action === "delete") return "danger";
  return "neutral";
}

const columns: Column<AuditRow>[] = [
  {
    id: "when",
    header: "When",
    sortable: true,
    sortType: "date",
    value: (r) => r.at,
    className: "whitespace-nowrap",
    cell: (r) => {
      const when = readableTime(r.at);
      return when.iso ? (
        <time dateTime={when.iso}>
          <span className="font-medium">{when.date}</span>{" "}
          <span className="text-muted-foreground block text-xs md:ml-1 md:inline">{when.time}</span>
        </time>
      ) : (
        <span>{when.date}</span>
      );
    },
  },
  {
    id: "who",
    header: "Who",
    sortable: true,
    hideBelow: "md",
    value: (r) => r.actor ?? "system",
    className: "whitespace-nowrap",
    cell: (r) =>
      r.actor ? (
        <code className="bg-muted rounded px-1.5 py-0.5 font-mono text-xs">{r.actor}</code>
      ) : (
        <span className="text-muted-foreground">system</span>
      ),
  },
  {
    id: "what",
    header: "What",
    sortable: true,
    value: (r) => `${r.entityType} ${r.action}`,
    className: "whitespace-nowrap",
    // The literal space between the two keeps the row's text readable as "companies insert".
    cell: (r) => (
      <>
        <span className="font-medium">{r.entityType}</span> <Badge variant={actionVariant(r.action)}>{r.action}</Badge>
      </>
    ),
  },
  {
    id: "changed",
    header: "Changed",
    value: (r) => r.changed.join(" "),
    cell: (r) =>
      r.changed.length > 0 ? (
        <ul className="flex max-w-xl flex-wrap gap-1 py-1 text-xs">
          {r.changed.map((c) => (
            <li key={c} className="bg-muted rounded px-1.5 py-0.5 font-mono">
              {c}
            </li>
          ))}
        </ul>
      ) : (
        <span className="text-muted-foreground">
          <span aria-hidden="true">—</span>
          <span className="sr-only">Nothing listed</span>
        </span>
      ),
  },
];

/** Searched as the person sees it: the readable date, the time, who, what and which columns changed. */
function searchText(r: AuditRow): string {
  const when = readableTime(r.at);
  return [when.date, when.time ?? "", r.actor ?? "system", r.entityType, r.action, r.changed.join(" ")].join(" ");
}

function caption(sort: SortState | null): string {
  if (!sort) return "Audit events, newest first";
  const by = { when: "time", who: "who", what: "what" }[sort.key] ?? "the column";
  return `Audit events, sorted by ${by} ${sort.dir === "asc" ? "ascending" : "descending"}`;
}

/**
 * The audit events: search over what is shown, sort by time, who or what, and 50 to a page. The page loads the latest
 * events (the module caps them), so all of this happens in the browser over those rows; the entity filter (links) is
 * handed in as `filters` because it lives in the URL.
 */
export function AuditTable({
  rows,
  filters,
  empty,
}: {
  rows: AuditRow[];
  filters: ReactNode;
  /** Shown in the table when there are no events (for example under a filter nothing matches). */
  empty?: ReactNode;
}) {
  return (
    <DataTable
      columns={columns}
      rows={rows}
      rowKey={(r) => r.id}
      caption={caption}
      noun="events"
      searchLabel="Search the audit log"
      searchPlaceholder="Search who, what or field"
      searchText={searchText}
      filters={filters}
      pageSize={50}
      empty={empty}
    />
  );
}
