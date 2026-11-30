import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { devSignInAction } from "./dev-sign-in";

const ACCOUNTS = [
  { who: "carol", name: "Carol Iyer", role: "Viewer at Patel Hardware (read-only view)" },
  { who: "alice", name: "Alice Sharma", role: "Owner of Sharma Traders (full view, incl. members, roles, audit)" },
  { who: "bob", name: "Bob Patel", role: "Owner of Patel Hardware, Accountant at Sharma Traders" },
] as const;

/**
 * LOCAL DEVELOPMENT ONLY (`next dev`, rendered when NODE_ENV is "development"): one-click sign-in for the seeded demo
 * accounts. The button posts to a server action that refuses to run outside development; no secret is in this markup.
 * Never shown by a production build (an end-to-end test checks the production HTML).
 */
export function DevDemoHint({ problem }: { problem: string | null }) {
  return (
    <Alert variant="info" aria-label="Local demo accounts" className="space-y-3">
      <div>
        <p className="font-semibold">Developer shortcut: sign in as a demo user</p>
        <p className="text-xs">
          Shown only while you run <code>pnpm dev</code>. One click, no password or code to type.
        </p>
      </div>
      {problem ? (
        <p role="alert" className="text-destructive text-xs font-medium">
          {problem === "nopassword"
            ? "Could not read the local demo password. Run pnpm db:up, pnpm db:setup and pnpm db:seed first."
            : "Demo sign-in failed. Is Docker running? Try: pnpm db:up, pnpm db:setup, pnpm db:seed, then pnpm db:demo-login."}
        </p>
      ) : null}
      <ul className="space-y-2">
        {ACCOUNTS.map((a) => (
          <li key={a.who} className="flex flex-wrap items-center justify-between gap-2">
            <span className="min-w-0 text-xs">
              <strong className="block text-sm">{a.name}</strong>
              {a.role}
            </span>
            <form action={devSignInAction}>
              <input type="hidden" name="who" value={a.who} />
              <Button type="submit" size="sm" variant="outline">
                Sign in as {a.name.split(" ")[0]}
              </Button>
            </form>
          </li>
        ))}
      </ul>
      <p className="text-xs">
        Prefer typing? Run <code>pnpm db:demo-login</code> in a terminal: it prints each e-mail, the password and the
        current code.
      </p>
    </Alert>
  );
}
