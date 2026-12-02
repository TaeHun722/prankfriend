import { describe, expect, it } from "vitest";
import { resolveCurrentRound } from "@/features/game-server/resolution-service";
import type { PhaseDurations } from "@/features/game-engine/round-manager";
import { MemoryStore } from "./memory-store";

const D: PhaseDurations = { negotiationMs: 60_000, actionMs: 30_000, resultMs: 8_000, actionGraceMs: 1000, settlementBufferMs: 1500 };
const NOW = Date.parse("2026-01-01T00:00:05Z");

describe("resolveCurrentRound", () => {
  it("settles a round: scores, integrity, public log, RESULT phase", async () => {
    const s = MemoryStore.game({ a: "REPAIR", b: "LOOT", c: ["INVESTIGATE", "b"], d: null });
    const out = await resolveCurrentRound(s, "s1", NOW, D);
    expect(out.status).toBe("completed");
    const session = s.sessions.get("s1")!;
    expect(session.phase).toBe("RESULT");
    expect(session.city_integrity).toBe(100 - 20 + 12 - 10);
    expect(session.public_action_counts).toEqual({ REPAIR: 1, LOOT: 1, INVESTIGATE: 1, SABOTAGE: 0, PASS: 1 });
    expect(session.public_logs).toHaveLength(1);
    expect(Date.parse(session.phase_ends_at.replace(" ", "T"))).toBe(NOW + 8000);
    expect(s.players.get("c")!.score).toBe(3);
    expect(s.players.get("b")!.score).toBe(2);
    expect(s.resolutions[0]!.status).toBe("completed");
    // nothing private leaks into the public session record
    expect(JSON.stringify(session)).not.toMatch(/INVESTIGATE"?:\s*\{|targetPlayerId|mission/);
  });

  it("missing submissions become PASS", async () => {
    const s = MemoryStore.game({ a: null, b: null, c: null, d: null });
    await resolveCurrentRound(s, "s1", NOW, D);
    expect(s.sessions.get("s1")!.public_action_counts!.PASS).toBe(4);
    expect(s.sessions.get("s1")!.city_integrity).toBe(80);
  });

  it("skips when the session is not in ACTION/RESOLVING", async () => {
    const s = MemoryStore.game({ a: "REPAIR", b: "REPAIR", c: "REPAIR", d: "REPAIR" });
    s.sessions.get("s1")!.phase = "NEGOTIATION";
    expect(await resolveCurrentRound(s, "s1", NOW, D)).toEqual({ status: "skipped", phase: "NEGOTIATION" });
    expect(s.resolutions).toHaveLength(0);
  });

  it("ends the game as DESTROYED with zero mission points and finishes the room", async () => {
    const s = MemoryStore.game({ a: "LOOT", b: "LOOT", c: "LOOT", d: "LOOT" }, { a: "IRON_MIND" });
    s.sessions.get("s1")!.city_integrity = 50;
    await resolveCurrentRound(s, "s1", NOW, D);
    expect(s.sessions.get("s1")!).toMatchObject({ phase: "ENDED", outcome: "DESTROYED", phase_ends_at: "" });
    expect(s.players.get("a")!.mission_score).toBe(0);
    expect(s.roomStatus).toBe("FINISHED");
  });

  it("round 5 survival pays mission scores once", async () => {
    const s = MemoryStore.game({ a: "REPAIR", b: "REPAIR", c: "REPAIR", d: "REPAIR" }, { a: "IRON_MIND" });
    Object.assign(s.sessions.get("s1")!, { round: 5 });
    s.actions.forEach((x) => (x.round = 5));
    await resolveCurrentRound(s, "s1", NOW, D);
    await resolveCurrentRound(s, "s1", NOW + 1, D);
    expect(s.sessions.get("s1")!).toMatchObject({ phase: "ENDED", outcome: "SURVIVED" });
    expect(s.players.get("a")!).toMatchObject({ score: 2, mission_score: 4 });
  });

  it("throws (does not guess) when a resolution exists without an input snapshot", async () => {
    const s = MemoryStore.game({ a: "REPAIR", b: "REPAIR", c: "REPAIR", d: "REPAIR" });
    s.resolutions.push({ id: "bad", session_id: "s1", round: 1, status: "processing", input_snapshot: null, result_snapshot: null, completed_at: "" });
    await expect(resolveCurrentRound(s, "s1", NOW, D)).rejects.toThrow(/snapshot/);
  });
});
