import "server-only";
import { getServerEnv } from "./env.server";
import { createLogger } from "./logging";

/**
 * The application logger (server-only). JSON lines on stdout (debug/info) and stderr (warn/error), level from
 * the validated LOG_LEVEL, every field and message redacted. Never log secrets, request bodies or financial
 * payloads: redaction is a safety net, not a licence.
 */
export const logger = createLogger({
  level: getServerEnv().LOG_LEVEL,
  sink: (level, line) => {
    if (level === "error" || level === "warn") console.error(line);
    else console.log(line);
  },
});
