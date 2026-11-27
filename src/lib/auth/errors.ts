/**
 * Authentication / tenant-access errors. Messages are CONSTANT and generic on purpose (SD-12): they never say
 * whether a company exists, whether a membership is invited or suspended, or whether an account exists. The
 * detail goes to the (redacted) server log, never to the caller.
 */
export class UnauthenticatedError extends Error {
  constructor() {
    super("Authentication required.");
    this.name = "UnauthenticatedError";
  }
}

export class TenantAccessError extends Error {
  constructor() {
    super("Access to this company is not available.");
    this.name = "TenantAccessError";
  }
}
