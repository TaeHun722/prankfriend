import { describe, expect, it } from "vitest";
import { resolveRound } from "@/features/game-engine/resolver";
import { validateAction } from "@/features/game-engine/action-validator";
import { byId, makeInput } from "./helpers";

describe("resolveRound", () => {
  it("applies repair and loot", () => {
    const r = resolveRound(makeInput({ a: "REPAIR", b: "LOOT", c: "REPAIR", d: "REPAIR" }, { cityIntegrityBefore: 50 }));
    expect(r.cityIntegrityAfter).toBe(50 - 20 + 36 - 10);
    expect(byId(r, "a").finalActionScore).toBe(2);
    expect(byId(r, "b").finalActionScore).toBe(4);
    expect(byId(r, "a").missionProgress.successfulRepairs).toBe(1);
    expect(byId(r, "b").missionProgress.successfulLoots).toBe(1);
  });

  it("caps integrity at 100", () => {
    const r = resolveRound(makeInput({ a: "REPAIR", b: "REPAIR", c: "REPAIR", d: "REPAIR" }));
    expect(r.cityIntegrityAfter).toBe(100);
  });

  it("sabotaged repair has no effect and gives no sabotage points", () => {
    const r = resolveRound(makeInput({ a: "REPAIR", b: ["SABOTAGE", "a"], c: "PASS", d: "PASS" }));
    expect(r.cityIntegrityAfter).toBe(80);
    expect(byId(r, "a").finalActionScore).toBe(0);
    expect(byId(r, "a").nullified).toBe(true);
    expect(byId(r, "a").missionProgress.timesSabotaged).toBe(1);
    expect(byId(r, "b").finalActionScore).toBe(0);
    expect(byId(r, "b").missionProgress.effectiveSabotages).toBe(1);
  });

  it("spec example 4-2: double sabotage on a loot, investigation shows LOOT with no reward", () => {
    const r = resolveRound(
      makeInput({
        P1: "REPAIR",
        P2: "LOOT",
        P3: ["INVESTIGATE", "P2"],
        P4: ["SABOTAGE", "P2"],
        P5: ["SABOTAGE", "P2"],
        P6: "REPAIR",
      }),
    );
    expect(byId(r, "P2").finalActionScore).toBe(0);
    expect(byId(r, "P2").missionProgress.timesSabotaged).toBe(1);
    expect(byId(r, "P4").finalActionScore).toBe(2);
    expect(byId(r, "P5").finalActionScore).toBe(2);
    expect(byId(r, "P1").finalActionScore).toBe(2);
    expect(byId(r, "P6").finalActionScore).toBe(2);
    expect(byId(r, "P3").investigation).toEqual({ round: 1, targetPlayerId: "P2", observedAction: "LOOT" });
    expect(byId(r, "P3").finalActionScore).toBe(0);
    expect(byId(r, "P3").missionProgress.successfulDetections).toBe(0);
    expect(r.cityIntegrityAfter).toBe(100); // 100-20+24 capped
    expect(r.log.actionCounts).toEqual({ REPAIR: 2, LOOT: 1, INVESTIGATE: 1, SABOTAGE: 2, PASS: 0 });
  });

  it("successful investigation of a successful loot: +3 / -2", () => {
    const r = resolveRound(makeInput({ a: "LOOT", b: ["INVESTIGATE", "a"], c: "REPAIR", d: "REPAIR" }));
    expect(byId(r, "b").finalActionScore).toBe(3);
    expect(byId(r, "b").missionProgress.successfulDetections).toBe(1);
    expect(byId(r, "a").finalActionScore).toBe(4 - 2);
    expect(byId(r, "a").missionProgress.timesInvestigated).toBe(1);
  });

  it("multiple investigators all get +3, looter loses only 2", () => {
    const r = resolveRound(makeInput({ a: "LOOT", b: ["INVESTIGATE", "a"], c: ["INVESTIGATE", "a"], d: "REPAIR" }));
    expect(byId(r, "b").finalActionScore).toBe(3);
    expect(byId(r, "c").finalActionScore).toBe(3);
    expect(byId(r, "a").finalActionScore).toBe(2);
    expect(byId(r, "a").missionProgress.timesInvestigated).toBe(2);
  });

  it("sabotaged investigation produces no result and does not count as investigated", () => {
    const r = resolveRound(makeInput({ a: "LOOT", b: ["INVESTIGATE", "a"], c: ["SABOTAGE", "b"], d: "REPAIR" }));
    expect(byId(r, "b").investigation).toBeNull();
    expect(byId(r, "a").missionProgress.timesInvestigated).toBe(0);
    expect(byId(r, "a").finalActionScore).toBe(4);
    expect(byId(r, "c").finalActionScore).toBe(0);
  });

  it("sabotage cannot nullify sabotage", () => {
    const r = resolveRound(makeInput({ a: ["SABOTAGE", "b"], b: ["SABOTAGE", "c"], c: "LOOT", d: "PASS" }));
    expect(byId(r, "b").nullified).toBe(false);
    expect(byId(r, "a").missionProgress.effectiveSabotages).toBe(0);
    expect(byId(r, "c").nullified).toBe(true);
    expect(byId(r, "b").finalActionScore).toBe(2);
  });

  it("PASS: no effect, shows as PASS to investigators and in stats", () => {
    const r = resolveRound(makeInput({ a: "PASS", b: ["INVESTIGATE", "a"], c: ["SABOTAGE", "a"], d: "PASS" }));
    expect(r.cityIntegrityAfter).toBe(80);
    expect(byId(r, "b").investigation?.observedAction).toBe("PASS");
    expect(byId(r, "a").nullified).toBe(false);
    expect(byId(r, "c").missionProgress.effectiveSabotages).toBe(0);
    expect(r.log.actionCounts.PASS).toBe(2);
  });

  it("records last sabotage round", () => {
    const r = resolveRound(makeInput({ a: ["SABOTAGE", "b"], b: "REPAIR", c: "PASS", d: "PASS" }, { round: 3 }));
    expect(byId(r, "a").lastSabotageRound).toBe(3);
    expect(byId(r, "b").lastSabotageRound).toBe(0);
  });

  it("does not check destruction right after the disaster", () => {
    const r = resolveRound(makeInput({ a: "REPAIR", b: "REPAIR", c: "PASS", d: "PASS" }, { cityIntegrityBefore: 15 }));
    expect(r.cityIntegrityAfter).toBe(15 - 20 + 24);
    expect(r.outcome).toBe("ONGOING");
  });

  it("is deterministic and does not mutate input", () => {
    const input = makeInput({ a: "LOOT", b: ["INVESTIGATE", "a"], c: ["SABOTAGE", "d"], d: "REPAIR" });
    const snapshot = JSON.stringify(input);
    expect(resolveRound(input)).toEqual(resolveRound(input));
    expect(JSON.stringify(input)).toBe(snapshot);
  });
});

describe("validateAction", () => {
  const base = { actorId: "a", round: 2, lastSabotageRound: 0, playerIds: ["a", "b", "c", "d"] };
  it("rejects self investigation / sabotage", () => {
    expect(validateAction({ ...base, actionType: "INVESTIGATE", targetPlayerId: "a" }).ok).toBe(false);
    expect(validateAction({ ...base, actionType: "SABOTAGE", targetPlayerId: "a" }).ok).toBe(false);
  });
  it("rejects players from another room", () => {
    expect(validateAction({ ...base, actionType: "SABOTAGE", targetPlayerId: "zz" })).toMatchObject({ code: "INVALID_TARGET" });
  });
  it("requires / forbids targets", () => {
    expect(validateAction({ ...base, actionType: "INVESTIGATE", targetPlayerId: null }).ok).toBe(false);
    expect(validateAction({ ...base, actionType: "REPAIR", targetPlayerId: "b" }).ok).toBe(false);
    expect(validateAction({ ...base, actionType: "LOOT", targetPlayerId: null }).ok).toBe(true);
  });
  it("blocks consecutive sabotage", () => {
    expect(validateAction({ ...base, lastSabotageRound: 1, actionType: "SABOTAGE", targetPlayerId: "b" })).toMatchObject({
      code: "SABOTAGE_COOLDOWN",
    });
    expect(validateAction({ ...base, round: 3, lastSabotageRound: 1, actionType: "SABOTAGE", targetPlayerId: "b" }).ok).toBe(true);
  });
});
