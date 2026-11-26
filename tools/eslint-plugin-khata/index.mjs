/**
 * Local ESLint plugin: Khata Grid guardrails.
 *
 * These rules encode APPROVED decisions (D-006 amended, D-007 principle, D-001 module boundaries)
 * and the owner's required security controls. They are guardrails against common mistakes, not
 * proofs of correctness: see the header of each rule for exactly what it does and does not catch.
 * Behaviour is verified by tests/lint/guardrails.test.ts, which runs the PROJECT'S REAL ESLint
 * configuration so the wiring (which rule applies to which files) is tested too.
 */
import noFloatMoney from "./rules/no-float-money.mjs";
import noTenantIdInMutationSchema from "./rules/no-tenant-id-in-mutation-schema.mjs";
import { noServerImportInClient, requireServerOnly } from "./rules/server-only-boundary.mjs";

const plugin = {
  meta: { name: "eslint-plugin-khata", version: "0.0.0" },
  rules: {
    "no-float-money": noFloatMoney,
    "no-tenant-id-in-mutation-schema": noTenantIdInMutationSchema,
    "require-server-only": requireServerOnly,
    "no-server-import-in-client": noServerImportInClient,
  },
};

export default plugin;
