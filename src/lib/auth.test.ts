import { describe, expect, it } from "vitest";
import { isResponse, isValidUsername, usernameToEmail } from "./auth";

describe("auth helpers", () => {
  it("usernameToEmail lower-cases and appends the student domain", () => {
    expect(usernameToEmail("Minh_07")).toBe("minh_07@hocsinh.local");
  });

  it("isValidUsername accepts only 3+ lowercase letters, digits, _ . -", () => {
    expect(isValidUsername("minh_07")).toBe(true);
    expect(isValidUsername("mi")).toBe(false);
    expect(isValidUsername("minh 07")).toBe(false);
    expect(isValidUsername("Minh")).toBe(false);
    expect(isValidUsername("abc")).toBe(true);
    expect(isValidUsername("a".repeat(20))).toBe(true);
    expect(isValidUsername("a".repeat(21))).toBe(false);
    expect(isValidUsername("minh.07")).toBe(false);
    expect(isValidUsername("minh-07")).toBe(false);
  });

  it("isResponse narrows Response objects", () => {
    expect(isResponse(Response.json({ error: "x" }, { status: 401 }))).toBe(true);
    expect(isResponse({ id: "1" })).toBe(false);
  });
});
