/**
 * Environment validation (pure, no I/O) - queue item Q3, build standard §2/§3, INV-10.
 *
 * Rules enforced here:
 *  1. Every variable the server needs is declared in ONE schema and validated at boot (fail fast).
 *  2. A missing/invalid configuration is reported by VARIABLE NAME and PROBLEM only. Values are never
 *     put in an error: they may be secrets (a wrong value pasted into the wrong variable is common).
 *  3. Development/test may default NON-secret settings; production never guesses (NODE_ENV is required).
 *  4. Nothing secret-like may be exposed to the browser: any `NEXT_PUBLIC_*` variable must be declared in
 *     DECLARED_PUBLIC_ENV (currently none) and must not have a secret-like name.
 *
 * Reading `process.env` happens only in ./../env.server.ts; this module takes the source as an argument so
 * every case can be tested without touching the real environment.
 */
import { z } from "zod";

export const LOG_LEVELS = ["debug", "info", "warn", "error", "silent"] as const;
export type LogLevelSetting = (typeof LOG_LEVELS)[number];

/** Public (browser-visible) variables that are ALLOWED to exist. Empty on purpose; add with a review. */
export const DECLARED_PUBLIC_ENV: readonly string[] = [];

/** Names that must never be public, whatever the prefix. Matches the intent of INV-10. */
const SECRET_LIKE_NAME =
  /(SECRET|PASSWORD|PASSWD|PRIVATE|SERVICE_?ROLE|DATABASE_URL|DB_URL|CONNECTION_STRING|JWT|CREDENTIAL|API_?KEY)/i;

export type EnvProblem = "missing" | "invalid" | "forbidden_public" | "undeclared_public";
export interface EnvIssue {
  readonly name: string;
  readonly problem: EnvProblem;
}

/** Thrown for any configuration problem. The message lists names and problems only - never values. */
export class EnvValidationError extends Error {
  readonly issues: readonly EnvIssue[];

  constructor(issues: readonly EnvIssue[]) {
    super(
      `Invalid environment configuration: ${issues.map((i) => `${i.name} (${i.problem})`).join(", ")}. ` +
        "Values are never shown. See .env.example for the variables and their rules.",
    );
    this.name = "EnvValidationError";
    this.issues = issues;
  }
}

/**
 * The application connects as the restricted `app_runtime` role and NEVER as an owner/admin role (D-031, AC-E7).
 * Hosted pooler user names look like `app_runtime.<project-ref>`, hence the optional suffix. The URL (which
 * contains a password) is never echoed: a failure reports only the variable name.
 */
export function isRuntimeDatabaseUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") return false;
    if (url.hostname === "" || url.pathname.length < 2) return false;
    return /^app_runtime(\..+)?$/.test(decodeURIComponent(url.username));
  } catch {
    return false; // unparsable URL or malformed percent-encoding
  }
}

/** Base URL of the Supabase Auth (GoTrue) API: `http://127.0.0.1:54321` locally, `https://<ref>.supabase.co/auth/v1` hosted. */
export function isAuthApiUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (url.protocol === "http:" || url.protocol === "https:") && url.username === "" && url.password === "";
  } catch {
    return false;
  }
}

/** An http(s) origin only (no path, query, fragment or credentials): the public base URL of the application. */
export function isHttpOrigin(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      (url.protocol === "http:" || url.protocol === "https:") &&
      url.username === "" &&
      url.password === "" &&
      url.pathname === "/" &&
      url.search === "" &&
      url.hash === "" &&
      !value.endsWith("//")
    );
  } catch {
    return false;
  }
}

export const INVITATION_DELIVERIES = ["disabled", "capture"] as const;
export type InvitationDeliverySetting = (typeof INVITATION_DELIVERIES)[number];

const serverSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]),
  LOG_LEVEL: z.enum(LOG_LEVELS).optional(),
  DATABASE_URL: z.string().refine(isRuntimeDatabaseUrl),
  AUTH_API_URL: z.string().refine(isAuthApiUrl),
  /** Supabase publishable key (not a secret; sent as the `apikey` header). Needed by hosted projects, not by the local stack. */
  SUPABASE_PUBLISHABLE_KEY: z.string().min(1).optional(),
  /** How invitations are delivered (D-039). `disabled` (default) sends nothing; `capture` is an in-memory outbox for tests
   *  and is REFUSED in production. A real provider needs a new adapter AND the owner's approval (D-018). */
  INVITATION_DELIVERY: z.enum(INVITATION_DELIVERIES).optional(),
  /** Public base URL of the app, used only to build the one-time invitation link (never taken from request headers). */
  APP_ORIGIN: z.string().refine(isHttpOrigin).optional(),
  /** Operational-log retention in days (D-038 rule 7). The application stores no logs: this value is for the log
   *  platform / drain configuration and is logged once at boot. Audit records are NOT affected (no automatic deletion). */
  LOG_RETENTION_DAYS: z
    .string()
    .regex(/^[1-9][0-9]{0,3}$/)
    .optional(),
});

export interface ServerEnv {
  readonly NODE_ENV: "development" | "test" | "production";
  /** Resolved log level: explicit value, else development "debug", test "silent", production "info". */
  readonly LOG_LEVEL: LogLevelSetting;
  /** Connection string of the restricted `app_runtime` role. Contains a password: never log it. */
  readonly DATABASE_URL: string;
  readonly AUTH_API_URL: string;
  readonly SUPABASE_PUBLISHABLE_KEY: string | undefined;
  readonly INVITATION_DELIVERY: InvitationDeliverySetting;
  readonly APP_ORIGIN: string | undefined;
  /** Operational-log retention in days (1-3650, default 30). Not the retention of the financial audit log (D-038). */
  readonly LOG_RETENTION_DAYS: number;
}

export type EnvSource = Readonly<Record<string, string | undefined>>;

/** Problems with NEXT_PUBLIC_* variables present in the source (browser-exposure guard). */
export function checkPublicEnvNames(source: EnvSource): EnvIssue[] {
  const issues: EnvIssue[] = [];
  for (const name of Object.keys(source)) {
    if (!name.startsWith("NEXT_PUBLIC_")) continue;
    if (SECRET_LIKE_NAME.test(name)) issues.push({ name, problem: "forbidden_public" });
    else if (!DECLARED_PUBLIC_ENV.includes(name)) issues.push({ name, problem: "undeclared_public" });
  }
  return issues;
}

/**
 * Validate a raw environment. Empty or whitespace-only values count as unset. Throws EnvValidationError
 * (names and problems only) on any problem; returns a frozen, typed object otherwise.
 */
export function parseServerEnv(source: EnvSource): ServerEnv {
  const raw: Record<string, string | undefined> = {};
  for (const key of Object.keys(serverSchema.shape)) {
    const value = source[key];
    raw[key] = value === undefined || value.trim() === "" ? undefined : value;
  }

  const issues: EnvIssue[] = [];
  const parsed = serverSchema.safeParse(raw);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const name = String(issue.path[0] ?? "ENV");
      issues.push({ name, problem: raw[name] === undefined ? "missing" : "invalid" });
    }
  }
  issues.push(...checkPublicEnvNames(source));
  if (parsed.success) {
    const d = parsed.data;
    // Production never uses the test outbox, and a production origin must be https (links are sent to people).
    if (d.NODE_ENV === "production" && d.INVITATION_DELIVERY === "capture")
      issues.push({ name: "INVITATION_DELIVERY", problem: "invalid" });
    if (d.NODE_ENV === "production" && d.APP_ORIGIN !== undefined && !d.APP_ORIGIN.startsWith("https://"))
      issues.push({ name: "APP_ORIGIN", problem: "invalid" });
    if (d.LOG_RETENTION_DAYS !== undefined && Number.parseInt(d.LOG_RETENTION_DAYS, 10) > 3650)
      issues.push({ name: "LOG_RETENTION_DAYS", problem: "invalid" });
  }
  if (issues.length > 0 || !parsed.success) throw new EnvValidationError(issues);

  const {
    NODE_ENV,
    LOG_LEVEL,
    DATABASE_URL,
    AUTH_API_URL,
    SUPABASE_PUBLISHABLE_KEY,
    INVITATION_DELIVERY,
    APP_ORIGIN,
    LOG_RETENTION_DAYS,
  } = parsed.data;
  const defaultLevel: LogLevelSetting = NODE_ENV === "production" ? "info" : NODE_ENV === "test" ? "silent" : "debug";
  return Object.freeze({
    NODE_ENV,
    LOG_LEVEL: LOG_LEVEL ?? defaultLevel,
    DATABASE_URL,
    AUTH_API_URL,
    SUPABASE_PUBLISHABLE_KEY,
    INVITATION_DELIVERY: INVITATION_DELIVERY ?? "disabled",
    APP_ORIGIN,
    LOG_RETENTION_DAYS: LOG_RETENTION_DAYS === undefined ? 800 : Number.parseInt(LOG_RETENTION_DAYS, 10),
  });
}
