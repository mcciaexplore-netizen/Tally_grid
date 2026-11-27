/**
 * Shared helpers for the local-database scripts (queue item Q4). LOCAL stack only: every connection here
 * targets 127.0.0.1 and refuses anything else, so a script can never be pointed at a hosted database by
 * accident (D-018: the hosted Supabase project is not touched).
 */
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const LOCAL_DIR = path.join(ROOT, "infra", "local");
export const ENV_FILE = path.join(LOCAL_DIR, ".env");
export const COMPOSE_FILE = path.join(LOCAL_DIR, "compose.yaml");

export const DB_HOST = "127.0.0.1";
export const DB_PORT = 54322;
export const AUTH_URL = "http://127.0.0.1:54321";
export const DB_NAME = "postgres";

/** A throwaway database name may be chosen through KHATA_DB_NAME (used only by the rebuild test). */
export function dbName() {
  const name = process.env.KHATA_DB_NAME ?? DB_NAME;
  if (!/^[a-z][a-z0-9_]{0,40}$/.test(name)) throw new Error("KHATA_DB_NAME must be a simple lower-case identifier");
  return name;
}

const KEYS = ["POSTGRES_PASSWORD", "GOTRUE_JWT_SECRET", "APP_OWNER_PASSWORD", "APP_RUNTIME_PASSWORD"];

function secret() {
  // URL-safe so it can sit in a connection string without escaping.
  return randomBytes(33).toString("base64url");
}

/** Create infra/local/.env with random local-only secrets if it does not exist. Never overwrites. */
export function ensureLocalEnv() {
  if (existsSync(ENV_FILE)) return false;
  const body = KEYS.map((k) => `${k}=${secret()}`).join("\n") + "\n";
  writeFileSync(ENV_FILE, body, { mode: 0o600 });
  return true;
}

export function loadLocalEnv() {
  if (!existsSync(ENV_FILE)) {
    throw new Error("infra/local/.env is missing. Run `pnpm db:env` (generates random local-only secrets).");
  }
  const out = {};
  for (const line of readFileSync(ENV_FILE, "utf8").split(/\r?\n/)) {
    const m = /^([A-Z0-9_]+)=(.*)$/.exec(line);
    if (m) out[m[1]] = m[2];
  }
  for (const k of KEYS)
    if (!out[k]) throw new Error(`infra/local/.env is missing ${k}. Delete it and run \`pnpm db:env\`.`);
  return out;
}

/** Connection settings for a database role on the local stack (password from the local env file). */
export function localConnection(role) {
  const env = loadLocalEnv();
  const password = {
    postgres: env.POSTGRES_PASSWORD,
    supabase_admin: env.POSTGRES_PASSWORD,
    app_owner: env.APP_OWNER_PASSWORD,
    app_runtime: env.APP_RUNTIME_PASSWORD,
  }[role];
  if (!password) throw new Error(`Unknown local role: ${role}`);
  return { host: DB_HOST, port: DB_PORT, database: dbName(), user: role, password };
}

/** postgres://role:password@127.0.0.1:54322/postgres (URL-encoded). Used to hand a URL to Prisma. */
export function localUrl(role, params = "") {
  const c = localConnection(role);
  return `postgresql://${encodeURIComponent(c.user)}:${encodeURIComponent(c.password)}@${c.host}:${c.port}/${c.database}${params}`;
}
