/**
 * Server-only guardrails (Next.js docs: "Server and Client Components > Preventing environment
 * poisoning"). The `server-only` package turns an accidental client import into a BUILD error;
 * these two rules give the same feedback earlier (in the editor / lint) and make the convention
 * mandatory for the files that must never reach a browser.
 *
 *  khata/require-server-only          -> files configured as server-only must `import "server-only"`
 *  khata/no-server-import-in-client   -> a "use client" file must not import server-only code
 */

/** Import sources that are server-only by convention (repositories, services, DB access, server env). */
const SERVER_SOURCE_PATTERNS = [
  /^server-only$/,
  /(^|\/)[^/]*\.server(\.[cm]?[jt]sx?)?$/,
  /(^|\/)lib\/db(\/|$)/,
  /(^|\/)modules\/[^/]+\/(repo|service)(\.[cm]?[jt]sx?)?$/,
  /^\.\.?\/(repo|service)(\.[cm]?[jt]sx?)?$/,
];

const isServerSource = (source) => SERVER_SOURCE_PATTERNS.some((re) => re.test(source));

/** @type {import("eslint").Rule.RuleModule} */
export const requireServerOnly = {
  meta: {
    type: "problem",
    docs: { description: 'Require `import "server-only"` in files that must never be bundled for the browser.' },
    schema: [],
    messages: {
      missing:
        'This file is server-only by convention (repository, service, database access or server environment). Add `import "server-only";` at the top so importing it from a Client Component fails the build.',
    },
  },
  create(context) {
    return {
      Program(node) {
        const has = node.body.some(
          (stmt) =>
            stmt.type === "ImportDeclaration" && stmt.source.value === "server-only" && stmt.specifiers.length === 0,
        );
        if (!has) context.report({ node, loc: { line: 1, column: 0 }, messageId: "missing" });
      },
    };
  },
};

/** @type {import("eslint").Rule.RuleModule} */
export const noServerImportInClient = {
  meta: {
    type: "problem",
    docs: { description: "Disallow importing server-only modules from a file marked `use client`." },
    schema: [],
    messages: {
      serverInClient:
        'A "use client" file must not import `{{source}}`: it is server-only and would leak server code, secrets or database access to the browser. Move the call to a Server Component / Server Action and pass plain data down.',
    },
  },
  create(context) {
    return {
      Program(program) {
        const isClient = program.body.some(
          (stmt) => stmt.type === "ExpressionStatement" && stmt.directive === "use client",
        );
        if (!isClient) return;
        for (const stmt of program.body) {
          if (stmt.type === "ImportDeclaration" && isServerSource(String(stmt.source.value))) {
            context.report({ node: stmt, messageId: "serverInClient", data: { source: String(stmt.source.value) } });
          }
        }
      },
    };
  },
};
