# Tenant-input review registry

Decision: D-006 (as amended by the owner) and D-028. Enforced by the lint rule `khata/no-tenant-id-in-mutation-schema`.

A browser-supplied company identifier is **only a selection/request hint, never proof of access**. Every place where the browser can supply a tenant identifier (a Zod schema key, `formData.get("companyId")`, a field destructured from `await request.json()`) must be **explicitly reviewed** and registered here, and the code must carry a tag:

```ts
// tenant-input-reviewed: TIR-001 <reason of at least 10 characters>
```

The lint rule fails if the tag is missing, if its id is not listed in the table below, or if the reason is too short. Because this file is versioned, every reviewed input is an auditable record, and a change to it shows up in code review.

**A registry entry is a record of a human review. It does not make the value trustworthy.** For every tenant-scoped operation the server must still authenticate the user, verify current membership and permission from trusted server-side data, and establish tenant context inside the transaction (D-006).

Who may approve an entry is an owner decision (open; see `docs/decisions.md` D-028). Until the owner defines it, an entry needs the project owner's explicit sign-off recorded in the *Reviewed by* column.

| Id | Location (file and export) | Purpose | Server re-verifies membership? | Reviewed by | Date |
|----|----------------------------|---------|--------------------------------|-------------|------|
| TIR-000 | *(reserved for automated lint tests; not a real input)* | Fixture id used by `tests/lint/guardrails.test.ts` | n/a | n/a | 2026-11-27 |
| TIR-001 | `src/app/companies/[companyId]/page.tsx` (route parameter `companyId`) | Selection hint: which company the user wants to open | Yes — `getCompanyOverview` → `withTenant` → `app.is_member()` inside the transaction, before any company data is read; every refusal is the same generic 404 | pending owner sign-off (D-028) | 2026-11-27 |

**Not a schema, so not registered here (reviewed in D-035):** `withTenant(user, companyIdHint, fn)` in `src/lib/db/context.server.ts` receives a browser-supplied company id as a *selection hint*. It is validated as a UUID and then **verified against an active membership inside the transaction** (`app.is_member`) before any tenant context is set; every refusal is the same generic error. Every caller of `withTenant` passes an identity from `getVerifiedUser()`; a user id from a request body cannot type-check or pass the runtime brand.
