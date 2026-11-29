# Registration policy — invite-only (provisional, D-046)

> Status: **provisional initial product policy, set by the owner on 2026-11-29.** Public sign-up stays **disabled**. Paid e-mail delivery stays **disabled** (D-018, D-039). This document says exactly what that means in practice and what it costs.

## The policy
1. **No public registration.** `/login` has no "create account" path; the Auth service refuses sign-up (local: `GOTRUE_DISABLE_SIGNUP=true`, tested in `tests/db/auth.test.ts`; hosted: the same switch must be verified — see hosted-readonly-inspection.md item 3).
2. **An account exists only if the platform administrator created it** (the owner). Locally: `pnpm db:seed` and `pnpm db:create-user -- <email> <name>` (local stack only). Hosted: Supabase dashboard → Authentication → Users → *Add user* with "auto confirm" — a hosted change **performed by the owner**, never by the assistant, and the application never holds a service-role key (D-011, D-034).
3. **Access to a company is by invitation.** A company Owner/Admin creates an invitation (company + role + e-mail); with delivery disabled they receive a one-time link and send it themselves (D-039). The invitee must **already have an account** with the invited, confirmed e-mail address and signs in to accept.
4. **Two-step verification (TOTP) is required for Owner and Admin** (D-048) before they can use a company.

## What this costs (so the owner can judge it)
- Every new person needs the owner (or another platform administrator) to create their account first: it is a manual step and a bottleneck. It is the price of no public sign-up, no e-mail provider and no service-role key in the application.
- The first password is chosen by the administrator and shared out of band. **There is no in-app "change my password" or "forgot password" yet** (a password reset e-mail needs the e-mail provider). Until it exists, passwords are administrator-managed — flagged as a gap.
- There is no self-service account recovery for MFA (Auth offers no backup codes): an Owner who loses the authenticator device is locked out until the platform administrator removes the factor in the Auth dashboard — flagged as a gap and in the production checklist.

## When this policy should be revisited
When an e-mail provider is approved (D-018): then invitation e-mails, password reset and self-service registration with verification become possible and the policy can be loosened by an explicit decision. Until then nothing in the code enables sign-up.
