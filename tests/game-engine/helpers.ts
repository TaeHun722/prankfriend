import { emptyProgress } from "@/features/game-engine/constants";
import { resolveRound } from "@/features/game-engine/resolver";
import type { MissionId, PlayerRoundInput, ResolvedActionType, RoundInput, RoundResult } from "@/features/game-engine/types";

export type Act = ResolvedActionType | [ResolvedActionType, string];

export function makeInput(acts: Record<string, Act>, opts: Partial<RoundInput> = {}): RoundInput {
  const players: PlayerRoundInput[] = Object.entries(acts).map(([id, a]) => ({
    playerId: id,
    missionId: "CITIZEN" as MissionId,
    action: Array.isArray(a) ? a[0] : a,
    targetPlayerId: Array.isArray(a) ? a[1] : null,
    scoreBefore: 0,
    progressBefore: emptyProgress(),
    lastSabotageRound: 0,
  }));
  return { round: 1, totalRounds: 5, cityIntegrityBefore: 100, players, ...opts };
}

export const byId = (r: RoundResult, id: string) => r.players.find((p) => p.playerId === id)!;

/** Run all 5 rounds (or until destroyed) feeding each result into the next input. */
export function playGame(
  roundsActs: Record<string, Act>[],
  missions: Record<string, MissionId> = {},
): RoundResult[] {
  const results: RoundResult[] = [];
  let input = makeInput(roundsActs[0]!);
  input.players.forEach((p) => (p.missionId = missions[p.playerId] ?? "CITIZEN"));
  for (let r = 1; r <= 5; r++) {
    const res = resolveRound({ ...input, round: r });
    results.push(res);
    if (res.nextPhase === "ENDED") break;
    const nextActs = roundsActs[r] ?? roundsActs[roundsActs.length - 1]!;
    const base = makeInput(nextActs);
    input = {
      ...input,
      cityIntegrityBefore: res.cityIntegrityAfter,
      players: base.players.map((p) => {
        const prev = byId(res, p.playerId);
        return {
          ...p,
          missionId: missions[p.playerId] ?? "CITIZEN",
          scoreBefore: prev.finalActionScore,
          progressBefore: prev.missionProgress,
          lastSabotageRound: prev.lastSabotageRound,
        };
      }),
    };
  }
  return results;
}
