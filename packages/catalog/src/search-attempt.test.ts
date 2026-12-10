import { describe, expect, it, vi } from "vitest";
import { runSearchAttempts } from "./search-attempt";

describe("arama süre sınırı", () => {
  it("süre dolup boş kalırsa bir kez daha dener", async () => {
    const attempt = vi.fn().mockResolvedValueOnce({ hits: [], partial: true }).mockResolvedValueOnce({ hits: [1], partial: false });
    expect(await runSearchAttempts(attempt)).toEqual({ hits: [1], partial: false });
    expect(attempt).toHaveBeenCalledTimes(2);
  });

  it("gerçekten sonuç yoksa veya kısmi sonuç varsa tekrar denemez", async () => {
    for (const value of [{ hits: [], partial: false }, { hits: [1], partial: true }]) {
      const attempt = vi.fn().mockResolvedValue(value);
      expect(await runSearchAttempts(attempt)).toEqual(value);
      expect(attempt).toHaveBeenCalledTimes(1);
    }
  });
});
