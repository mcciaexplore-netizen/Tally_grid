import { balanceParts, formatAmount } from "@/modules/reports";
import type { BalanceView } from "../_components/amount";

/**
 * A signed balance (decimal string) as the text a report shows: Indian digit grouping and its side. Pure shaping of
 * the module's own formatters; no arithmetic and no number is changed.
 */
export function balanceView(signed: string): BalanceView {
  const { amount, side } = balanceParts(signed);
  return { amount: formatAmount(amount), side };
}
