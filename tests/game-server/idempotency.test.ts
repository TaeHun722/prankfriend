import { describe, expect, it } from "vitest";
import { resolveCurrentRound } from "@/features/game-server/resolution-service";
import type { PhaseDurations } from "@/features/game-engine/round-manager";
import { MemoryStore } from "./memory-store";

const D: PhaseDurations = { negotiationMs: 60_000, actionMs: 30_000, resultMs: 8_000, actionGraceMs: 1000, settlementBufferMs: 1500 };
const NOW = Date.parse("2026-01-01T00:00:05Z");
const acts = {
  p1: "REPAIR",
  p2: "LOOT",
  p3: ["INVESTIGATE", "p2"],
  p4: ["SABOTAGE", "p1"],
  p5: "LOOT",
  p6: ["INVESTIGATE", "p5"],
} as const;

const fresh = () => MemoryStore.game(acts as never);

async function reference() {
  const s = fresh();
  await resolveCurrentRound(s, "s1", NOW, D);
  return s.snapshot();
}

describe("settlement idempotency", () => {
  it("repeated calls apply scores exactly once", async () => {
    const s = fresh();
    for (let i = 0; i < 5; i++) await resolveCurrentRound(s, "s1", NOW + i * 1000, D);
    expect(s.snapshot()).toBe(await reference());
    expect(s.players.get("p6")!.score).toBe(3);
    expect(s.players.get("p5")!.score).toBe(2);
  });

  it("re-applying a completed result after the session regressed is harmless", async () => {
    const s = fresh();
    await resolveCurrentRound(s, "s1", NOW, D);
    s.sessions.get("s1")!.phase = "RESOLVING"; // e.g. a stale write landed late
    await resolveCurrentRound(s, "s1", NOW + 5000, D);
    expect(s.snapshot()).toBe(await reference());
  });

  it("concurrent calls (different 'now') converge on one snapshot and one result", async () => {
    const s = fresh();
    await Promise.all(Array.from({ length: 8 }, (_, i) => resolveCurrentRound(s, "s1", NOW + i, D)));
    expect(s.resolutions).toHaveLength(1);
    const startedAt = (s.resolutions[0]!.input_snapshot as { startedAt: number }).startedAt;
    // re-run sequentially from that same snapshot time → identical state
    const ref = fresh();
    await resolveCurrentRound(ref, "s1", startedAt, D);
    expect(s.snapshot()).toBe(ref.snapshot());
  });

  it("recovers from a crash mid-way through player updates", async () => {
    const s = fresh();
    s.crashOnPlayerWrite = 3;
    await expect(resolveCurrentRound(s, "s1", NOW, D)).rejects.toThrow("simulated crash");
    expect(s.sessions.get("s1")!.phase).toBe("RESOLVING");
    expect(s.resolutions[0]!.status).toBe("processing");
    s.crashOnPlayerWrite = null;
    // a late action arriving after the snapshot must not change the outcome
    await resolveCurrentRound(s, "s1", NOW + 60_000, D);
    expect(s.snapshot()).toBe(await reference());
  });

  it("same input snapshot always yields the same result snapshot", async () => {
    const a = fresh();
    const b = fresh();
    await resolveCurrentRound(a, "s1", NOW, D);
    await resolveCurrentRound(b, "s1", NOW, D);
    expect(a.resolutions[0]!.result_snapshot).toEqual(b.resolutions[0]!.result_snapshot);
  });
});
