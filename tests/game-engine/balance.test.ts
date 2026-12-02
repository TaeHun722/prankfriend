import { describe, expect, it } from "vitest";
import { playGame } from "./helpers";

const six = (repairs: number) =>
  Object.fromEntries(Array.from({ length: 6 }, (_, i) => [`p${i}`, i < repairs ? "REPAIR" : "LOOT"])) as Record<string, "REPAIR" | "LOOT">;

describe("balance", () => {
  it("A: 4 repair + 2 loot survives with 79", () => {
    const res = playGame([six(4)]);
    expect(res.map((r) => r.cityIntegrityAfter)).toEqual([100, 100, 98, 91, 79]);
    expect(res.at(-1)!.outcome).toBe("SURVIVED");
  });

  it("B: 3 repair + 3 loot is destroyed in round 5", () => {
    const res = playGame([six(3)]);
    expect(res.map((r) => r.cityIntegrityAfter)).toEqual([86, 67, 43, 14, -20]);
    expect(res.at(-1)!.outcome).toBe("DESTROYED");
    expect(res.at(-1)!.round).toBe(5);
  });

  it("C: everyone loots → destroyed in round 2", () => {
    const res = playGame([six(0)]);
    expect(res.map((r) => r.cityIntegrityAfter)).toEqual([20, -65]);
    expect(res.at(-1)!.outcome).toBe("DESTROYED");
  });

  it("D: everyone repairs → integrity never exceeds 100", () => {
    const res = playGame([six(6)]);
    expect(res.map((r) => r.cityIntegrityAfter)).toEqual([100, 100, 100, 100, 100]);
    expect(res.at(-1)!.outcome).toBe("SURVIVED");
  });
});
