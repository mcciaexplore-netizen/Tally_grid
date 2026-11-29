# Invitation e-mail — architecture, current state, and what a production provider needs

> Status: **delivery is DISABLED and no provider is selected or approved** (D-039, D-018: no paid service without the owner's explicit approval). The workflow is complete and tested without any provider. This document lists what must be decided and configured before real e-mail is switched on.

## 1. What exists
- An invitation binds **one company, one role and one recipient e-mail**; the token is 256 random bits, stored **only as SHA-256**, single-use, expiring (default 7 days, hard cap 30), revocable; accepting needs a signed-in user whose verified e-mail equals the invited e-mail. Every failure is the same generic refusal. Tests: `tests/db/invitations.test.ts` (19), `src/modules/invitations/invitations.test.ts`, `tests/db/phase1a-modules.test.ts`, E2E.
- `InvitationDelivery` (`src/modules/invitations/delivery.ts`) has two implementations: `disabled` (default; sends nothing) and `capture` (in-memory outbox for tests; **refused in production** by the environment schema). `INVITATION_DELIVERY` selects; anything else (e.g. `smtp`) is rejected at boot.
- With delivery disabled the **inviter** is shown the one-time link once (`/invitations/accept#t=<token>`). It is never stored, never logged (redaction + test), never in the audit log (the audit records only that a link was issued and whether it was delivered), and cannot be recovered: revoke and re-issue instead. The token is in the URL **fragment**, which browsers never send to a server.

## 2. What it does not do (blocked owner items)
- **It does not create Auth accounts.** Public sign-up is off and the application holds no service-role key (D-034, D-011). An invitee needs an existing, e-mail-verified account. How brand-new users register requires verification e-mail — i.e. this provider — and an owner decision on the sign-up policy (open registration vs invitation-only account creation, SD-10/SD-11).
- It does not send reminders or notifications of any kind.

## 3. Adding a real provider (needs the owner's approval first)
1. **Owner selects a provider and approves the cost** (vendor-verified price, plan, data-processing terms; D-018). Nothing is purchased or activated by the assistant.
2. Record a decision in `docs/decisions.md` (provider, region, data processed: recipient address, company name, role name, inviter name, one-time link).
3. Implement one new adapter of `InvitationDelivery`, add its id to `INVITATION_DELIVERIES` in `src/lib/env/schema.ts` and to `createDelivery`, add **unit tests with a fake HTTP transport** (success, timeout, rate limit, provider 4xx/5xx, partial failure, no secret in any log line).
4. Configuration (all **server-only**, never `NEXT_PUBLIC_*`; the environment schema already rejects secret-looking public names): the provider's API key or SMTP credentials, the verified sender address, `APP_ORIGIN` (https, no path — the link host is **never** taken from request headers, to prevent host-header poisoning). Store the key in the hosting platform's secret store; never commit it; rotate on staff change.
5. DNS and deliverability: a **dedicated sender domain** with SPF, DKIM and DMARC (start with `p=none`, move to `quarantine`/`reject`), a monitored reply/abuse address, and bounce/complaint handling (suppress addresses that bounce; do not retry hard bounces).
6. Message content: company name, role name, who invited, the expiry, the link; **no** other tenant data, no account details, no password, no financial data. Plain-text part included. The link text must not be logged by the sender adapter or the provider's request logging (check the provider's log retention and disable body logging).
7. Abuse limits before enabling: per-company and per-recipient send limits, the existing cap of 100 pending invitations per company, and an alert on unusual volume. (App-level rate limiting beyond GoTrue's is not implemented — SD-11.)
8. Production gate: send to a test mailbox on the real domain, confirm SPF/DKIM/DMARC pass, confirm the one-time link works end to end, confirm no link or address appears in application or provider logs, record the evidence.

## 4. Failure behaviour (already implemented)
A delivery failure never blocks or rolls back the invitation: the invitation exists and the inviter is shown the link as in the disabled case; the failure is logged as `invitations.delivery_failed` with the invitation id only.
