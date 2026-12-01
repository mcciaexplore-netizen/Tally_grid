"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";

/** Plain data from the server (the labels are already written out): this file imports nothing server-only. */
export interface YearChoice {
  id: string;
  text: string;
  startDate: string;
  endDate: string;
}

export interface LedgerChoice {
  id: string;
  text: string;
}

/**
 * The period picker shared by every report: a financial-year select that FILLS the two date inputs, and the two date
 * inputs themselves. It is an ordinary GET form, so the URL carries the choice and can be shared or bookmarked. The
 * year select has no `name` on purpose: only `from`, `to` (and `ledgerId`) are sent, and without JavaScript the date
 * inputs still work. The server validates everything again; nothing here is trusted.
 */
export function PeriodForm({
  years,
  from: initialFrom,
  to: initialTo,
  ledgers,
  ledgerId,
}: {
  years: YearChoice[];
  from: string;
  to: string;
  /** Present only on the Ledger statement: the ledger picker. */
  ledgers?: LedgerChoice[];
  ledgerId?: string;
}) {
  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(initialTo);
  // The select shows the year whose dates are exactly the two inputs, else "Custom dates": no extra state to drift.
  const selectedYear = years.find((y) => y.startDate === from && y.endDate === to)?.id ?? "";

  return (
    <form method="get" aria-label="Report period" className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-12">
        {ledgers ? (
          <div className="sm:col-span-2 lg:col-span-12">
            <Field id="report-ledger" label="Ledger">
              <Select id="report-ledger" name="ledgerId" defaultValue={ledgerId ?? ""} required>
                <option value="">Choose a ledger</option>
                {ledgers.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.text}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        ) : null}
        <div className="sm:col-span-2 lg:col-span-4">
          <Field id="report-year" label="Financial year">
            <Select
              id="report-year"
              value={selectedYear}
              onChange={(event) => {
                const year = years.find((y) => y.id === event.target.value);
                if (year) {
                  setFrom(year.startDate);
                  setTo(year.endDate);
                }
              }}
            >
              <option value="">Custom dates</option>
              {years.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.text}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="lg:col-span-3">
          <Field id="report-from" label="From">
            <Input
              id="report-from"
              name="from"
              type="date"
              min="1900-01-01"
              max="2100-12-31"
              value={from}
              onChange={(event) => setFrom(event.target.value)}
              required
            />
          </Field>
        </div>
        <div className="lg:col-span-3">
          <Field id="report-to" label="To">
            <Input
              id="report-to"
              name="to"
              type="date"
              min="1900-01-01"
              max="2100-12-31"
              value={to}
              onChange={(event) => setTo(event.target.value)}
              required
            />
          </Field>
        </div>
        <div className="flex items-end sm:col-span-2 lg:col-span-2">
          <Button type="submit" className="h-10 w-full">
            Show report
          </Button>
        </div>
      </div>
    </form>
  );
}
