#!/usr/bin/env node
/**
 * Bring an EMPTY (or already set up) local database to the current state, reproducibly:
 * generate local secrets -> bootstrap roles/schemas -> apply every migration -> generate the Prisma client.
 * Requires `pnpm db:up` first. Safe to re-run.
 */
import { spawnSync } from "node:child_process";
import { ROOT, ensureLocalEnv } from "./lib.mjs";

ensureLocalEnv();
for (const args of [
  ["scripts/db/bootstrap.mjs"],
  ["scripts/db/prisma.mjs", "migrate", "deploy"],
  ["scripts/db/prisma.mjs", "generate"],
]) {
  const r = spawnSync(process.execPath, args, { cwd: ROOT, stdio: "inherit" });
  if (r.status !== 0) process.exit(r.status ?? 1);
}
console.log("Local database is ready.");
