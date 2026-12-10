import { describe, expect, it } from "vitest";
import { RESET_TTL_MS, createResetToken, verifyResetToken } from "./reset-token";

describe("şifre sıfırlama anahtarı", () => {
  const token = createResetToken("c1", "hash-1", 1000);

  it("süresi içinde ve aynı şifreyle geçerli", () => {
    expect(verifyResetToken(token, "hash-1", 2000)).toBe(true);
  });

  it("süre dolunca, şifre değişince veya kurcalanınca geçersiz", () => {
    expect(verifyResetToken(token, "hash-1", 1001 + RESET_TTL_MS)).toBe(false);
    expect(verifyResetToken(token, "hash-2", 2000)).toBe(false);
    expect(verifyResetToken(token.replace("c1", "c2"), "hash-1", 2000)).toBe(false);
    expect(verifyResetToken("", "hash-1", 2000)).toBe(false);
  });
});
