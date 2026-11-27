import { describe, expect, it } from "vitest";
import { assertVerifiedUser, isVerifiedUser, issueVerifiedUser } from "./verified-user.server";

const ID = "3f0c6a52-8d1e-4d8e-9a43-0b6f8f1d2c11";

describe("VerifiedUser", () => {
  it("is issued for a UUID, lower-cased, and frozen", () => {
    const u = issueVerifiedUser({ id: ID.toUpperCase(), email: "a@b.test", emailConfirmed: true });
    expect(u).toEqual({ id: ID, email: "a@b.test", emailConfirmed: true });
    expect(Object.isFrozen(u)).toBe(true);
    expect(isVerifiedUser(u)).toBe(true);
  });

  it.each([
    "",
    "not-a-uuid",
    "123",
    "3f0c6a52-8d1e-4d8e-9a43-0b6f8f1d2c1",
    "3f0c6a52-8d1e-4d8e-9a43-0b6f8f1d2c111",
    `${ID}; DROP TABLE x`,
  ])("refuses to issue for the non-UUID id %j", (id) => {
    expect(() => issueVerifiedUser({ id, email: null, emailConfirmed: false })).toThrow(TypeError);
  });

  it("a hand-built object, a copy, a string or null is NOT verified (runtime brand, not just a type)", () => {
    const real = issueVerifiedUser({ id: ID, email: null, emailConfirmed: false });
    expect(isVerifiedUser({ id: ID, email: null, emailConfirmed: false })).toBe(false);
    expect(isVerifiedUser({ ...real })).toBe(false); // a copy loses the brand
    expect(isVerifiedUser(Object.create(real))).toBe(false);
    expect(isVerifiedUser(ID)).toBe(false);
    expect(isVerifiedUser(null)).toBe(false);
    expect(isVerifiedUser(undefined)).toBe(false);
    expect(isVerifiedUser(JSON.parse(JSON.stringify(real)))).toBe(false); // survives no serialisation round trip
  });

  it("assertVerifiedUser throws for anything that was not issued", () => {
    expect(() => assertVerifiedUser({ id: ID })).toThrow(TypeError);
    expect(() => assertVerifiedUser(ID)).toThrow(TypeError);
    expect(() => assertVerifiedUser(issueVerifiedUser({ id: ID, email: null, emailConfirmed: false }))).not.toThrow();
  });
});
