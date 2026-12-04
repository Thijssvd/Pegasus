// @vitest-environment jsdom
// Without an account the app must show the sign-in screen and nothing else.
import { describe, it, expect, beforeAll } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const wait = async (fn) => { for (let i = 0; i < 100 && !fn(); i++) await new Promise((r) => setTimeout(r, 20)); };

describe("sign-in gate", () => {
  beforeAll(async () => {
    const html = readFileSync(resolve(__dirname, "..", "index.html"), "utf8");
    document.body.className = "gated";
    document.body.innerHTML = /<body[^>]*>([\s\S]*)<\/body>/.exec(html)[1].replace(/<script[\s\S]*?<\/script>/g, "");
    localStorage.clear();
    await import("../src/main.js");
    await wait(() => document.getElementById("authForm"));
  });

  it("shows the sign-in form and hides the app", () => {
    expect(document.getElementById("authGate").classList.contains("hidden")).toBe(false);
    expect(document.body.classList.contains("gated")).toBe(true);
    expect(document.getElementById("authEmail")).not.toBeNull();
    expect(document.getElementById("authPass")).not.toBeNull();
    expect(document.getElementById("view").textContent.trim()).toBe("");
  });

  it("does not offer open sign-up or offline mode", () => {
    const text = document.getElementById("authCard").textContent;
    expect(text).not.toMatch(/create account/i);
    expect(text).not.toMatch(/continue offline/i);
  });

  it("asks for both fields before contacting the server", async () => {
    document.querySelector('#authForm button[type="submit"]').click();
    await wait(() => document.getElementById("authMsg").textContent);
    expect(document.getElementById("authMsg").textContent).toMatch(/email and password/i);
  });

  it("explains how to get a new password", () => {
    document.querySelector('[data-action="authForgot"]').click();
    expect(document.getElementById("authMsg").textContent).toMatch(/manager/i);
  });

  it("development mode can open the app without an account", async () => {
    document.querySelector('[data-action="authLocal"]').click();
    await wait(() => document.getElementById("view").textContent.trim());
    expect(document.body.classList.contains("gated")).toBe(false);
    expect(document.getElementById("view").textContent.length).toBeGreaterThan(20);
  });
});