// IDs for records stored in the database (uuid format).

export function newId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  const h = () => Math.floor(Math.random() * 0x10000).toString(16).padStart(4, "0");
  return h() + h() + "-" + h() + "-4" + h().slice(1) + "-" + (8 + Math.floor(Math.random() * 4)).toString(16) + h().slice(1) + "-" + h() + h() + h();
}

// Same key -> same uuid, on every device. Used for routine (SOP) tasks so two
// phones generating the same day never create two copies.
export function keyUuid(key) {
  const s = String(key);
  let hex = "";
  for (let seed = 1; hex.length < 32; seed++) {
    let h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 2654435761);
      h2 = Math.imul(h2 ^ c, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    hex += (h1 >>> 0).toString(16).padStart(8, "0") + (h2 >>> 0).toString(16).padStart(8, "0");
  }
  hex = hex.slice(0, 32).split("");
  hex[12] = "5";                                            // version
  hex[16] = "89ab"[parseInt(hex[16], 16) % 4];              // variant
  const x = hex.join("");
  return x.slice(0, 8) + "-" + x.slice(8, 12) + "-" + x.slice(12, 16) + "-" + x.slice(16, 20) + "-" + x.slice(20);
}

export const taskKey = (sopId, yachtId, areaId, date) => [sopId, yachtId, areaId || "", date].join("|");

export const isUuid = (s) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(s || ""));