# See the app on your own machine (about 5 minutes)

> LOCAL only: it runs against the Docker database and Auth service on your computer. Nothing is deployed, nothing is sent anywhere. The accounting screens (chart of accounts, vouchers, reports) do not exist yet; what you see is everything built through Phase 1A.

## One-time setup
1. Start **Docker Desktop** and wait until it says it is running.
2. In a terminal at the project folder: `pnpm install --frozen-lockfile` (first time only).
3. `pnpm db:up` then `pnpm db:setup` then `pnpm db:seed` (creates two demo companies and three demo users).
4. `pnpm db:demo-mfa enrol` (gives the demo Owners their two-step verification; run once).

## Every time
5. `pnpm dev` and open **http://localhost:3000**.
6. Sign in. The demo password is the line `DEMO_USER_PASSWORD` in `infra/local/.env` (a random local-only value; open the file to read it).
   - **alice@demo.example.test** — Owner of *Sharma Traders*. The app asks for a six-digit code: run `pnpm db:demo-mfa code alice` in another terminal and type the number it prints (it changes every 30 seconds).
   - **bob@demo.example.test** — Owner of *Patel Hardware* and Accountant at *Sharma Traders* (code: `pnpm db:demo-mfa code bob`).
   - **carol@demo.example.test** — Viewer at *Patel Hardware*; **no code needed** — the quickest way to look around.

## What to look at
- **Your companies** → open one → **Overview** (profile; edit if you are Owner/Admin).
- **Members**: roles, suspend/reactivate, and **Invite someone** (you get a one-time link; e-mail sending is switched off by design).
- **Roles**: the permission matrix; create a custom role.
- **Financial years**: suggested April–March dates; create, lock, re-open (needs a reason).
- **Audit log**: who changed what (Owner/Admin/Auditor only).
- Header link **Two-step verification**: the MFA page. Try signing in as carol and as alice to see how the same company looks with different permissions.

## If something does not work
`pnpm db:ps` shows whether the database and Auth are up; `pnpm db:reset && pnpm db:up && pnpm db:setup && pnpm db:seed && pnpm db:demo-mfa enrol` rebuilds the local data from empty (local demo data only).
