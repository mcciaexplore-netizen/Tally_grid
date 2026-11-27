/** (Re)create the demo users and companies in the LOCAL stack before the browser tests run. Idempotent. */
export default async function globalSetup(): Promise<void> {
  const { seedDemo } = await import("../../../scripts/db/seed.mjs"); // ES module: dynamic import from CommonJS
  await seedDemo();
}
