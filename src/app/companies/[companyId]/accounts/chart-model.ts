import type { FormState } from "../../_components/form-ui";

/**
 * Plain, client-safe shapes and helpers for the chart-of-accounts screens. The page (a Server Component) computes
 * these from the module's data and passes them down as props; nothing here touches the server or a database.
 */

/** A group as the pickers need it: `label` is its path, e.g. "Current Assets / Bank Accounts". */
export interface GroupOption {
  id: string;
  parentId: string | null;
  name: string;
  nature: string;
  isActive: boolean;
  label: string;
}

export interface NatureOption {
  value: string;
  label: string;
}

/** A form's result. `values` echoes what was typed after a refusal, so a mistake does not lose the person's input. */
export interface ChartFormState extends FormState {
  values?: Record<string, string>;
}
export const INITIAL_CHART_FORM: ChartFormState = { error: null };

/** Ids of everything below `rootId` (not including it). Safe against a corrupt cycle. */
export function descendantIds(groups: readonly Pick<GroupOption, "id" | "parentId">[], rootId: string): Set<string> {
  const found = new Set<string>();
  const queue = [rootId];
  while (queue.length > 0) {
    const current = queue.pop()!;
    for (const g of groups) {
      if (g.parentId === current && !found.has(g.id) && g.id !== rootId) {
        found.add(g.id);
        queue.push(g.id);
      }
    }
  }
  return found;
}

/**
 * The groups a person may pick as "where does this belong?": active ones only (in the order given, which is tree
 * order), optionally only one class and without some ids. `keep` is the current choice of the thing being edited: it
 * stays in the list even when inactive, so saving an unrelated change never silently moves it.
 */
export function groupChoices(
  groups: readonly GroupOption[],
  options: { nature?: string | null; exclude?: ReadonlySet<string>; keep?: string | null } = {},
): GroupOption[] {
  return groups.filter(
    (g) =>
      (g.isActive || g.id === options.keep) &&
      (options.nature == null || g.nature === options.nature) &&
      !options.exclude?.has(g.id),
  );
}
