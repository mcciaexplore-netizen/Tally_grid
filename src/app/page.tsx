import { Button } from "@/components/ui/button";

export default function HomePage() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Khata Grid</h1>
      <p className="text-muted-foreground max-w-prose text-sm sm:text-base">
        Application shell and developer tooling only (Phase 0B, Step B). Sign-in, companies and accounting arrive in
        later, separately approved steps.
      </p>
      <Button asChild variant="outline">
        <a href="/api/health">Check service health</a>
      </Button>
    </div>
  );
}
