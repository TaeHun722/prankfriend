import { evaluateMission } from "./mission-evaluator";
import type { GameOutcome, MissionId, MissionProgress } from "./types";

export function cityOutcome(integrity: number, round: number, totalRounds: number): GameOutcome {
  if (integrity <= 0) return "DESTROYED";
  return round >= totalRounds ? "SURVIVED" : "ONGOING";
}

export interface StandingInput {
  playerId: string;
  score: number;
  missionId: MissionId;
  progress: MissionProgress;
}

export interface Standing extends StandingInput {
  missionScore: number;
  totalScore: number;
  isWinner: boolean;
}

/** Destroyed city: no mission points, nobody wins. Ties for first all win. */
export function computeStandings(players: StandingInput[], outcome: GameOutcome): Standing[] {
  const rows = players.map((p) => {
    const missionScore = outcome === "SURVIVED" ? evaluateMission(p.missionId, p.progress) : 0;
    return { ...p, missionScore, totalScore: p.score + missionScore, isWinner: false };
  });
  if (outcome === "SURVIVED" && rows.length > 0) {
    const best = Math.max(...rows.map((r) => r.totalScore));
    for (const r of rows) r.isWinner = r.totalScore === best;
  }
  return rows.sort((a, b) => b.totalScore - a.totalScore);
}
