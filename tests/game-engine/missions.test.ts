import { describe, expect, it } from "vitest";
import { emptyProgress } from "@/features/game-engine/constants";
import { assignMissions, evaluateMission, seededRandom } from "@/features/game-engine/mission-evaluator";
import { MISSION_IDS, type MissionProgress } from "@/features/game-engine/types";
import { playGame } from "./helpers";

const p = (o: Partial<MissionProgress>) => ({ ...emptyProgress(), ...o });

describe("mission evaluation", () => {
  it("CITIZEN", () => {
    expect(evaluateMission("CITIZEN", p({ successfulRepairs: 3 }))).toBe(5);
    expect(evaluateMission("CITIZEN", p({ successfulRepairs: 2 }))).toBe(0);
  });
  it("ALIBI", () => {
    expect(evaluateMission("ALIBI", p({ successfulLoots: 2 }))).toBe(5);
    expect(evaluateMission("ALIBI", p({ successfulLoots: 1 }))).toBe(0);
    expect(evaluateMission("ALIBI", p({ successfulLoots: 3, timesInvestigated: 1 }))).toBe(0);
    expect(evaluateMission("ALIBI", p({ successfulLoots: 3, timesSabotaged: 1 }))).toBe(0);
  });
  it("DETECTIVE", () => {
    expect(evaluateMission("DETECTIVE", p({ successfulDetections: 1 }))).toBe(4);
    expect(evaluateMission("DETECTIVE", p({}))).toBe(0);
  });
  it("IRON_MIND", () => {
    expect(evaluateMission("IRON_MIND", p({}))).toBe(4);
    expect(evaluateMission("IRON_MIND", p({ timesSabotaged: 1 }))).toBe(0);
  });
  it("OPPORTUNIST", () => {
    expect(evaluateMission("OPPORTUNIST", p({ successfulRepairs: 2, successfulLoots: 1 }))).toBe(4);
    expect(evaluateMission("OPPORTUNIST", p({ successfulRepairs: 2 }))).toBe(0);
    expect(evaluateMission("OPPORTUNIST", p({ successfulRepairs: 1, successfulLoots: 3 }))).toBe(0);
  });
  it("SNIPER", () => {
    expect(evaluateMission("SNIPER", p({ effectiveSabotages: 1 }))).toBe(4);
    expect(evaluateMission("SNIPER", p({}))).toBe(0);
  });
});

describe("missions through real rounds", () => {
  const filler = { r1: "REPAIR", r2: "REPAIR", r3: "REPAIR", r4: "REPAIR" } as const;

  it("DETECTIVE investigating a sabotaged loot earns nothing", () => {
    const res = playGame([{ ...filler, d: ["INVESTIGATE", "l"], l: "LOOT", s: ["SABOTAGE", "l"] }, { ...filler, d: "REPAIR", l: "REPAIR", s: "REPAIR" }], {
      d: "DETECTIVE",
    });
    expect(res.at(-1)!.players.find((x) => x.playerId === "d")!.missionScore).toBe(0);
  });

  it("IRON_MIND fails after one effective sabotage; SNIPER fails when sabotaging a SABOTAGE", () => {
    const res = playGame(
      [
        { ...filler, i: "REPAIR", s: ["SABOTAGE", "i"], x: ["SABOTAGE", "r1"] },
        { ...filler, i: "REPAIR", s: "REPAIR", x: "REPAIR" },
      ],
      { i: "IRON_MIND", s: "SNIPER" },
    );
    const last = res.at(-1)!;
    expect(last.outcome).toBe("SURVIVED");
    expect(last.players.find((x) => x.playerId === "i")!.missionScore).toBe(0);
    expect(last.players.find((x) => x.playerId === "s")!.missionScore).toBe(4);

    const res2 = playGame(
      [
        { ...filler, a: ["SABOTAGE", "b"], b: ["SABOTAGE", "r1"] },
        { ...filler, a: "REPAIR", b: "REPAIR" },
      ],
      { a: "SNIPER" },
    );
    expect(res2.at(-1)!.players.find((x) => x.playerId === "a")!.missionScore).toBe(0);
  });

  it("ALIBI fails if investigated once; mission reward is paid once and kept out of action score", () => {
    const res = playGame(
      [
        { ...filler, a: "LOOT", b: ["INVESTIGATE", "a"] },
        { ...filler, a: "LOOT", b: "REPAIR" },
      ],
      { a: "ALIBI", b: "ALIBI" },
    );
    const last = res.at(-1)!;
    const a = last.players.find((x) => x.playerId === "a")!;
    expect(a.missionProgress.successfulLoots).toBe(5);
    expect(a.missionScore).toBe(0);
    const r1 = last.players.find((x) => x.playerId === "r1")!;
    expect(r1.finalActionScore).toBe(10); // 5 repairs * 2, no mission points mixed in
    expect(res.slice(0, -1).every((r) => r.players.every((x) => x.missionScore === null))).toBe(true);
  });
});

describe("assignMissions", () => {
  const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`);
  it("4~6 players get unique missions", () => {
    for (const n of [4, 5, 6]) {
      const m = assignMissions(ids(n), seededRandom(`seed${n}`));
      expect(new Set(Object.values(m)).size).toBe(n);
    }
  });
  it("7~8 players: all six used, rest duplicated", () => {
    for (const n of [7, 8]) {
      const m = assignMissions(ids(n), seededRandom(`s${n}`));
      expect(Object.keys(m)).toHaveLength(n);
      expect(new Set(Object.values(m))).toEqual(new Set(MISSION_IDS));
    }
  });
  it("is deterministic per seed regardless of input order", () => {
    expect(assignMissions(ids(6), seededRandom("x"))).toEqual(assignMissions(ids(6).reverse(), seededRandom("x")));
  });
});
