import { describe, expect, it } from "vitest";
import { emptyProgress } from "@/features/game-engine/constants";
import { cityOutcome, computeStandings } from "@/features/game-engine/victory-checker";

describe("victory", () => {
  it("city outcome", () => {
    expect(cityOutcome(0, 2, 5)).toBe("DESTROYED");
    expect(cityOutcome(1, 4, 5)).toBe("ONGOING");
    expect(cityOutcome(1, 5, 5)).toBe("SURVIVED");
  });

  it("survived: mission points added, ties share the win", () => {
    const p = { ...emptyProgress(), successfulRepairs: 3 };
    const s = computeStandings(
      [
        { playerId: "a", score: 6, missionId: "CITIZEN", progress: p }, // 6+5
        { playerId: "b", score: 11, missionId: "SNIPER", progress: emptyProgress() }, // 11+0
        { playerId: "c", score: 3, missionId: "IRON_MIND", progress: emptyProgress() }, // 3+4
      ],
      "SURVIVED",
    );
    expect(s.filter((x) => x.isWinner).map((x) => x.playerId).sort()).toEqual(["a", "b"]);
    expect(s.find((x) => x.playerId === "a")!.totalScore).toBe(11);
  });

  it("destroyed: no mission points, no winners", () => {
    const s = computeStandings([{ playerId: "a", score: 9, missionId: "IRON_MIND", progress: emptyProgress() }], "DESTROYED");
    expect(s[0]!.missionScore).toBe(0);
    expect(s[0]!.isWinner).toBe(false);
  });
});
