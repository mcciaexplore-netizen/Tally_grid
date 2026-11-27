import { expect, type BrowserContext, type Page } from "@playwright/test";

// Playwright loads TypeScript as CommonJS, and the db scripts are ES modules: import them lazily (dynamic import).
type Seed = typeof import("../../../scripts/db/seed.mjs");
type Lib = typeof import("../../../scripts/db/lib.mjs");
let demo: { seed: Seed; lib: Lib } | undefined;

/** Call once per spec file (`test.beforeAll(initDemo)`) before using company(), user() or signIn(). */
export async function initDemo(): Promise<void> {
  demo ??= {
    seed: await import("../../../scripts/db/seed.mjs"),
    lib: await import("../../../scripts/db/lib.mjs"),
  };
}
const d = () => {
  if (!demo) throw new Error("initDemo() must run first (test.beforeAll(initDemo))");
  return demo;
};

export const COOKIE_ACCESS = "__Host-kg_at"; // production names: the E2E server is a production build
export const COOKIE_REFRESH = "__Host-kg_rt";

export const company = (key: "sharma" | "patel") => d().seed.DEMO_COMPANIES.find((c) => c.key === key)!;
export const user = (key: "alice" | "bob" | "carol") => d().seed.DEMO_USERS.find((u) => u.key === key)!;

/** Collect anything that would show the CSP or the page is broken: console errors, page errors, CSP violations. */
export function watchForProblems(page: Page): string[] {
  const problems: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") problems.push(`console.error: ${m.text()}`);
  });
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  void page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (e) => {
      console.error(`CSP violation: ${e.violatedDirective} ${e.blockedURI}`);
    });
  });
  return problems;
}

export async function signIn(
  page: Page,
  who: "alice" | "bob" | "carol",
  password = d().lib.demoPassword(),
): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("E-mail address").fill(user(who).email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

export async function signInAndWait(page: Page, who: "alice" | "bob" | "carol"): Promise<void> {
  await signIn(page, who);
  await expect(page).toHaveURL(/\/companies$/);
}

export async function sessionCookies(context: BrowserContext) {
  const all = await context.cookies();
  return {
    access: all.find((c) => c.name === COOKIE_ACCESS),
    refresh: all.find((c) => c.name === COOKIE_REFRESH),
    all,
  };
}

/** A JWT-shaped string whose `exp` is in the past, so only the refresh token can renew the session. */
export function staleJwt(): string {
  const b64 = (v: unknown) => Buffer.from(JSON.stringify(v)).toString("base64url");
  return `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ exp: Math.floor(Date.now() / 1000) - 600 })}.not-a-real-signature`;
}

/** The visible text of the main region, for comparing pages that must be indistinguishable. */
export async function mainText(page: Page): Promise<string> {
  return (await page.locator("main").innerText()).replace(/\s+/g, " ").trim();
}
