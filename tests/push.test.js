import { describe, it, expect } from "vitest";
import { urlBase64ToUint8Array, pushSupported, pushPermission, pushEnabledFlag } from "../src/push.js";

describe("web push helpers", () => {
  it("decodes base64url VAPID keys", () => {
    expect(Array.from(urlBase64ToUint8Array("AAAA"))).toEqual([0, 0, 0]);
  });

  it("accepts url-safe characters", () => {
    const bytes = urlBase64ToUint8Array("-_8");
    expect(bytes.length).toBe(2);
    expect(bytes[0]).toBe(0xfb);
    expect(bytes[1]).toBe(0xff);
  });

  it("reports unsupported outside a push-capable browser", () => {
    expect(pushSupported()).toBe(false);
    expect(pushPermission()).toBe("denied");
    expect(pushEnabledFlag()).toBe(false);
  });
});
