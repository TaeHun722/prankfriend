import {
  DETECTED_LOOT_PENALTY,
  DETECTION_REWARD,
  LOOT_INTEGRITY,
  LOOT_SCORE,
  MAX_INTEGRITY,
  REPAIR_INTEGRITY,
  REPAIR_SCORE,
  SABOTAGE_LOOT_REWARD,
  disasterDamageFor,
} from "./constants";
import { evaluateMission } from "./mission-evaluator";
import type { ActionCounts, PlayerRoundResult, RoundInput, RoundResult } from "./types";
import { cityOutcome } from "./victory-checker";

const NULLIFIABLE = new Set(["REPAIR", "LOOT", "INVESTIGATE"]);

/** Pure, deterministic round settlement. Same input → same output, always. */
export function resolveRound(input: RoundInput): RoundResult {
  const byId = new Map(input.players.map((p) => [p.playerId, p]));
  const validTarget = (actorId: string, t: string | null) => (t && t !== actorId && byId.has(t) ? t : null);

  const delta = new Map<string, number>();
  const progress = new Map(input.players.map((p) => [p.playerId, { ...p.progressBefore }]));
  const add = (id: string, n: number) => delta.set(id, (delta.get(id) ?? 0) + n);
  const prog = (id: string) => progress.get(id)!;

  // 1. disaster
  const disasterDamage = disasterDamageFor(input.round);

  // 2. sabotage → nullification (SABOTAGE itself can't be nullified)
  const nullified = new Set<string>();
  for (const p of input.players) {
    if (p.action !== "SABOTAGE") continue;
    const targetId = validTarget(p.playerId, p.targetPlayerId);
    if (!targetId) continue;
    const target = byId.get(targetId)!;
    if (!NULLIFIABLE.has(target.action)) continue;
    nullified.add(targetId);
    prog(p.playerId).effectiveSabotages += 1;
    if (target.action === "LOOT") add(p.playerId, SABOTAGE_LOOT_REWARD);
  }
  for (const id of nullified) prog(id).timesSabotaged += 1;

  // 3. repair / loot
  let repairTotal = 0;
  let lootTotal = 0;
  for (const p of input.players) {
    if (nullified.has(p.playerId)) continue;
    if (p.action === "REPAIR") {
      repairTotal += REPAIR_INTEGRITY;
      add(p.playerId, REPAIR_SCORE);
      prog(p.playerId).successfulRepairs += 1;
    } else if (p.action === "LOOT") {
      lootTotal += LOOT_INTEGRITY;
      add(p.playerId, LOOT_SCORE);
      prog(p.playerId).successfulLoots += 1;
    }
  }

  // 4. investigation
  const investigations = new Map<string, PlayerRoundResult["investigation"]>();
  const caughtLooters = new Set<string>();
  for (const p of input.players) {
    if (p.action !== "INVESTIGATE" || nullified.has(p.playerId)) continue;
    const targetId = validTarget(p.playerId, p.targetPlayerId);
    if (!targetId) continue;
    const target = byId.get(targetId)!;
    investigations.set(p.playerId, { round: input.round, targetPlayerId: targetId, observedAction: target.action });
    prog(targetId).timesInvestigated += 1;
    if (target.action === "LOOT" && !nullified.has(targetId)) {
      add(p.playerId, DETECTION_REWARD);
      prog(p.playerId).successfulDetections += 1;
      caughtLooters.add(targetId);
    }
  }
  for (const id of caughtLooters) add(id, -DETECTED_LOOT_PENALTY); // once per round, however many investigators

  // 6. city status
  const cityIntegrityAfter = Math.min(MAX_INTEGRITY, input.cityIntegrityBefore - disasterDamage + repairTotal - lootTotal);
  const outcome = cityOutcome(cityIntegrityAfter, input.round, input.totalRounds);
  const ended = outcome !== "ONGOING";

  // 7. public stats
  const actionCounts: ActionCounts = { REPAIR: 0, LOOT: 0, INVESTIGATE: 0, SABOTAGE: 0, PASS: 0 };
  for (const p of input.players) actionCounts[p.action] += 1;

  // 5. absolute per-player results
  const players: PlayerRoundResult[] = input.players.map((p) => {
    const scoreDelta = delta.get(p.playerId) ?? 0;
    const missionProgress = prog(p.playerId);
    return {
      playerId: p.playerId,
      finalActionScore: p.scoreBefore + scoreDelta,
      scoreDelta,
      missionProgress,
      lastSabotageRound: p.action === "SABOTAGE" ? input.round : p.lastSabotageRound,
      nullified: nullified.has(p.playerId),
      investigation: investigations.get(p.playerId) ?? null,
      missionScore: ended ? (outcome === "SURVIVED" ? evaluateMission(p.missionId, missionProgress) : 0) : null,
    };
  });

  return {
    round: input.round,
    log: {
      round: input.round,
      disasterDamage,
      integrityBefore: input.cityIntegrityBefore,
      integrityAfter: cityIntegrityAfter,
      actionCounts,
    },
    cityIntegrityAfter,
    outcome,
    // 8. next phase
    nextPhase: ended ? "ENDED" : "RESULT",
    players,
  };
}
