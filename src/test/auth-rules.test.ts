import { describe, expect, it } from "vitest";

// @ts-expect-error plain JS module without type declarations
import { passwordStrength, usernameProblem, validateSignUp } from "../hos/lib/authRules.js";

const asha = { name: "Asha Rao", username: "Asha.R", email: "Asha@Example.com", password: "longenough1" };

describe("sign-up rules", () => {
  it("accepts a complete, well-formed account", () => {
    expect(validateSignUp(asha)).toEqual({});
  });

  it("rejects a short password, a bad e-mail and a bad handle", () => {
    const errors = validateSignUp({ name: "A", username: "a!", email: "nope", password: "1234567" });
    expect(errors.username).toBeTruthy();
    expect(errors.email).toBeTruthy();
    expect(errors.password).toBeTruthy();
  });

  it("requires a name", () => {
    expect(validateSignUp({ ...asha, name: "  " }).name).toBeTruthy();
  });

  it("refuses reserved handles and handles of house listeners", () => {
    expect(usernameProblem("admin")).toBeTruthy();
    expect(usernameProblem("@Guest")).toBeTruthy();
    expect(usernameProblem("nightowl", ["nightowl"])).toBeTruthy();
    expect(usernameProblem("nightowl")).toBe("");
  });

  it("needs at least 8 characters before a password counts", () => {
    expect(passwordStrength("")).toBe(0);
    expect(passwordStrength("abc1234")).toBe(1);
    expect(passwordStrength("abcdefgh")).toBeGreaterThanOrEqual(2);
    expect(passwordStrength("a-long-Passphrase-42")).toBe(4);
  });
});
