"use client";

import { useId } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { NewGroupForm, StarterChartForm } from "./chart-forms";

/** The two ways to begin with an empty chart (shown to people who may manage it): the PROVISIONAL starter list, or nothing. */
export function EmptyChartChoices({ companyId }: { companyId: string }) {
  const uid = useId();
  return (
    <div className="grid w-full max-w-4xl gap-4 text-left md:grid-cols-2">
      <Card className="flex flex-col" role="group" aria-labelledby={`${uid}-starter-title`}>
        <CardHeader>
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle id={`${uid}-starter-title`} className="text-base">
              Load the starter chart
            </CardTitle>
            <Badge variant="warning">Provisional</Badge>
          </div>
          <CardDescription>
            The usual groups, such as Current Assets, Bank Accounts and Sales Accounts. Ledgers come afterwards.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex-1 space-y-4">
          <p id={`${uid}-starter-note`} className="text-sm">
            A starter list of groups modelled on Tally&apos;s structure. It has not been reviewed by a Chartered
            Accountant: you can rename, move or deactivate anything.
          </p>
        </CardContent>
        <CardFooter className="block">
          <StarterChartForm companyId={companyId} noteId={`${uid}-starter-note`} />
        </CardFooter>
      </Card>

      <Card className="flex flex-col" role="group" aria-labelledby={`${uid}-empty-title`}>
        <CardHeader>
          <CardTitle id={`${uid}-empty-title`} className="text-base">
            Start empty: add your own groups
          </CardTitle>
          <CardDescription>Create your first group yourself, then add more and your ledgers.</CardDescription>
        </CardHeader>
        <CardContent>
          <NewGroupForm companyId={companyId} parentId={null} announce />
        </CardContent>
      </Card>
    </div>
  );
}
