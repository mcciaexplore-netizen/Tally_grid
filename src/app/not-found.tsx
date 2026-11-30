import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

/**
 * The ONE page shown for a missing page, a company that does not exist AND a company the user may not open: the
 * three must be indistinguishable (SD-12), so this component says nothing specific.
 */
export default function NotFound() {
  return (
    <section className="mx-auto w-full max-w-lg pt-2 sm:pt-8">
      <Card>
        <CardContent className="flex flex-col items-center gap-4 py-8 text-center sm:py-10">
          <p aria-hidden="true" className="text-primary text-5xl font-semibold tracking-tight">
            404
          </p>
          <div className="space-y-2">
            <h1 className="text-xl font-semibold tracking-tight">Page not found</h1>
            <p className="text-muted-foreground mx-auto max-w-sm text-sm">
              This page does not exist, or you do not have access to it.
            </p>
          </div>
          <Link href="/companies" className={buttonVariants()}>
            Back to your companies
          </Link>
        </CardContent>
      </Card>
    </section>
  );
}
