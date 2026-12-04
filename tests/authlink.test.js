import { describe, it, expect } from "vitest";
import { parseAuthHash, authErrorMessage, validatePassword, userStatus, shareMessage } from "../src/lib/authlink.js";

describe("parseAuthHash", () => {
  it("is empty for normal tab hashes", () => {
    expect(parseAuthHash("#today")).toEqual({ type: null, error: null, hasTokens: false });
    expect(parseAuthHash("")).toEqual({ type: null, error: null, hasTokens: false });
    expect(parseAuthHash(undefined).type).toBeNull();
  });
  it("recognises an invite link", () => {
    const r = parseAuthHash("#access_token=abc&expires_in=3600&refresh_token=x&token_type=bearer&type=invite");
    expect(r.type).toBe("invite");
    expect(r.hasTokens).toBe(true);
    expect(r.error).toBeNull();
  });
  it("recognises a password reset link", () => {
    expect(parseAuthHash("#access_token=a&type=recovery").type).toBe("recovery");
  });
  it("ignores unknown types", () => {
    expect(parseAuthHash("#access_token=a&type=evil").type).toBeNull();
  });
  it("reads expired-link errors", () => {
    const r = parseAuthHash("#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired");
    expect(r.error).toBe("otp_expired");
    expect(r.errorDescription).toBe("Email link is invalid or has expired");
    expect(r.hasTokens).toBe(false);
  });
});

describe("authErrorMessage", () => {
  it("translates common errors into plain English", () => {
    expect(authErrorMessage({ message: "Invalid login credentials" })).toBe("Email or password is not correct.");
    expect(authErrorMessage("otp_expired")).toMatch(/expired/);
    expect(authErrorMessage({ message: "Failed to fetch" })).toMatch(/connection/);
    expect(authErrorMessage({ message: "Email not confirmed" })).toMatch(/invite link/);
  });
  it("falls back to the original message", () => {
    expect(authErrorMessage({ message: "Something odd" })).toBe("Something odd");
    expect(authErrorMessage(null)).toMatch(/try again/);
  });
});

describe("validatePassword", () => {
  it("requires at least 8 characters", () => {
    expect(validatePassword("short", "short")).toMatch(/8 characters/);
    expect(validatePassword("", "")).toMatch(/8 characters/);
  });
  it("requires both entries to match", () => {
    expect(validatePassword("longenough1", "longenough2")).toMatch(/match/);
  });
  it("rejects passwords over 72 characters", () => {
    const pw = "x".repeat(73);
    expect(validatePassword(pw, pw)).toMatch(/too long/);
  });
  it("accepts a good password", () => {
    expect(validatePassword("Harbour-2026", "Harbour-2026")).toBeNull();
    expect(validatePassword("Harbour-2026")).toBeNull();
  });
});

describe("userStatus", () => {
  const now = new Date("2026-12-04T12:00:00Z");
  it("shows deactivated before anything else", () => {
    expect(userStatus({ active: false, joined: true }, now).key).toBe("inactive");
  });
  it("shows invited when no password set yet", () => {
    expect(userStatus({ active: true, joined: false }, now).label).toMatch(/Invited/);
  });
  it("shows last sign-in in words", () => {
    expect(userStatus({ active: true, joined: true, last_sign_in_at: "2026-12-04T08:00:00Z" }, now).label).toMatch(/today/);
    expect(userStatus({ active: true, joined: true, last_sign_in_at: "2026-12-03T08:00:00Z" }, now).label).toMatch(/yesterday/);
    expect(userStatus({ active: true, joined: true, last_sign_in_at: "2026-11-30T08:00:00Z" }, now).label).toMatch(/4 days ago/);
  });
});

describe("shareMessage", () => {
  it("uses the first name and includes the link", () => {
    const m = shareMessage("invite", "Sophie Martin", "https://x/y");
    expect(m).toMatch(/^Hi Sophie,/);
    expect(m).toContain("https://x/y");
    expect(m).toMatch(/invited/);
    expect(shareMessage("login", "", "L")).toMatch(/^Hi there,.*login link/);
  });
});