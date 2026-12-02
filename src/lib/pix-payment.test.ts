import { expect, it } from "vitest";
import { webcrypto } from "node:crypto";
import { guestPixReference, pixCopyAndPaste } from "./pix-payment";

it("distingue duas diárias de R$ 15 e preserva a referência ao reabrir o link", async () => {
  const first = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeee1";
  const second = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeee2";
  const original = Object.getOwnPropertyDescriptor(globalThis, "crypto");
  Object.defineProperty(globalThis, "crypto", { configurable: true, value: webcrypto });
  try {
    const ref = await guestPixReference(first);
    const other = await guestPixReference(second);
    expect(ref).toMatch(/^[A-Z0-9]{25}$/);
    expect(await guestPixReference(first.toUpperCase())).toBe(ref);
    const encode = (id: string) => pixCopyAndPaste("quadra@example.org", "email", "Quadra", 1500, id);
    expect(encode(ref)).toContain("540515.00");
    expect(encode(ref)).toContain("62290525" + ref);
    expect(encode(ref)).not.toBe(encode(other));
  } finally {
    if (original) Object.defineProperty(globalThis, "crypto", original);
    else Reflect.deleteProperty(globalThis, "crypto");
  }
});
