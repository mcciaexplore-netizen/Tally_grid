/**
 * khata/no-tenant-id-in-mutation-schema  (decision D-006, approved WITH the owner's amendment)
 *
 * Owner-approved wording (verbatim from the execution queue):
 *   "A company identifier submitted by the browser may be used only as a selection/request hint,
 *    never as proof of access. ... Do not add a blanket lint rule that prevents a legitimate
 *    company-selection input; instead prohibit tenant IDs in ordinary business mutation schemas
 *    unless the specific schema is explicitly reviewed and the server re-verifies membership."
 *
 * So this rule is NOT a blanket ban. It applies only to files configured as business input schemas
 * (see eslint.config.mjs: src/modules/**\/schema.ts, *.schema.ts, schemas/**), and it flags a
 * tenant identifier key (companyId, company_id, tenantId, tenant_id) inside a Zod object schema
 * UNLESS the schema carries an explicit review annotation with a reason:
 *
 *   // tenant-input-reviewed: company selector for switching; membership re-verified server-side (D-006)
 *
 * The annotation may sit directly above the property or above the statement that declares the
 * schema. A missing or too-short reason is still an error. The annotation records that a human
 * reviewed the schema; it does NOT make the value trustworthy -- the server must still
 * authenticate, verify membership and permission from trusted data on every request.
 */

const TENANT_KEYS = new Set(["companyid", "tenantid", "companyuuid"]);
const SCHEMA_CALLEES = new Set(["object", "strictObject", "looseObject", "extend", "safeExtend", "merge"]);
const REVIEW_TAG = /tenant-input-reviewed:\s*(.*)/;
const MIN_REASON = 10;

const normalise = (key) => key.replace(/[_-]/g, "").toLowerCase();

function keyName(property) {
  if (property.computed) return null;
  if (property.key.type === "Identifier") return property.key.name;
  if (property.key.type === "Literal" && typeof property.key.value === "string") return property.key.value;
  return null;
}

/** @type {import("eslint").Rule.RuleModule} */
const rule = {
  meta: {
    type: "problem",
    docs: { description: "Disallow tenant ids in business input schemas unless explicitly reviewed (D-006)." },
    schema: [],
    messages: {
      tenantIdInSchema:
        "`{{key}}` is a tenant identifier in an input schema. A browser-supplied company id is only a selection hint, never proof of access (D-006). If this schema is a reviewed company-selection input, add `// tenant-input-reviewed: <reason, >= 10 chars>` above it and make the server re-verify membership.",
      reviewNeedsReason:
        "`tenant-input-reviewed:` on `{{key}}` needs a real reason (at least 10 characters) explaining why this schema may accept a tenant id.",
    },
  },
  create(context) {
    const sourceCode = context.sourceCode;

    function reviewTagFor(property) {
      // Comments directly above the property, then above each enclosing statement.
      const candidates = [property];
      let cur = property.parent;
      while (cur && cur.type !== "Program") {
        candidates.push(cur);
        cur = cur.parent;
      }
      for (const node of candidates) {
        for (const comment of sourceCode.getCommentsBefore(node)) {
          const m = REVIEW_TAG.exec(comment.value);
          if (m) return { reason: (m[1] ?? "").trim() };
        }
      }
      return null;
    }

    return {
      Property(property) {
        const key = keyName(property);
        if (!key || !TENANT_KEYS.has(normalise(key))) return;
        const obj = property.parent;
        if (!obj || obj.type !== "ObjectExpression") return;
        const call = obj.parent;
        if (!call || call.type !== "CallExpression" || !call.arguments.includes(obj)) return;
        const callee = call.callee;
        const calleeName =
          callee.type === "MemberExpression" && !callee.computed && callee.property.type === "Identifier"
            ? callee.property.name
            : null;
        if (!calleeName || !SCHEMA_CALLEES.has(calleeName)) return;

        const tag = reviewTagFor(property);
        if (!tag) {
          context.report({ node: property, messageId: "tenantIdInSchema", data: { key } });
        } else if (tag.reason.length < MIN_REASON) {
          context.report({ node: property, messageId: "reviewNeedsReason", data: { key } });
        }
      },
    };
  },
};

export default rule;
