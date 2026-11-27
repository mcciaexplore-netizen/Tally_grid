import Link from "next/link";

/**
 * The ONE page shown for a missing page, a company that does not exist AND a company the user may not open: the
 * three must be indistinguishable (SD-12), so this component says nothing specific.
 */
export default function NotFound() {
  return (
    <section className="space-y-3">
      <h1 className="text-xl font-semibold tracking-tight">Page not found</h1>
      <p className="text-muted-foreground text-sm">This page does not exist, or you do not have access to it.</p>
      <Link href="/companies" className="text-sm underline underline-offset-4">
        Back to your companies
      </Link>
    </section>
  );
}
