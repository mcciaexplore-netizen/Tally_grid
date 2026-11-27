/**
 * Runs once when a Next.js server instance starts and must finish before requests are served
 * (Next.js docs: "Instrumentation"). We use it to FAIL FAST on a bad configuration: an invalid or
 * incomplete environment stops the server at boot with a clear, secret-free message instead of
 * failing on the first request.
 */
export async function register(): Promise<void> {
  // instrumentation.ts only ever runs on the server and NEXT_RUNTIME is set by the framework (not a secret).
  // eslint-disable-next-line khata/require-server-only-for-server-apis -- framework flag, server-only file
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { getServerEnv } = await import("./lib/env.server");
    getServerEnv();
  }
}
