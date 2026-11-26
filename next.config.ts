import path from "node:path";
import type { NextConfig } from "next";

/**
 * Next.js configuration (Next.js 16, App Router, Turbopack by default).
 *
 * Deliberately minimal for Phase 0B Step B. Security headers, CSP and environment
 * validation are added in queue item Q3; nothing here reads environment variables.
 *
 * NOT enabled on purpose:
 * - `cacheComponents` / "use cache": tenant-scoped data must not be cached until a feature
 *   spec justifies it, with the tenant in the key and a cross-tenant test (architecture §8a).
 * - `experimental.agentFeedback`: not authorised by the project owner.
 */
const projectRoot = path.resolve(__dirname);

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Do not advertise the framework in an `X-Powered-By` response header.
  poweredByHeader: false,
  // The parent folder of this repository contains an unrelated project with its own
  // package.json / lockfile / next.config. Pin the roots explicitly so Next.js never
  // infers a workspace root outside this repository.
  turbopack: { root: projectRoot },
  outputFileTracingRoot: projectRoot,
};

export default nextConfig;
