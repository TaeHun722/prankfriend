import type { MissionId, MissionProgress } from "./types";

export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 8;
export const TOTAL_ROUNDS = 5;
export const INITIAL_INTEGRITY = 100;
export const MAX_INTEGRITY = 100;

/** index = round - 1 */
export const DISASTER_DAMAGE = [20, 25, 30, 35, 40] as const;

export const REPAIR_INTEGRITY = 12;
export const REPAIR_SCORE = 2;
export const LOOT_INTEGRITY = 10;
export const LOOT_SCORE = 4;
export const DETECTION_REWARD = 3;
export const DETECTED_LOOT_PENALTY = 2;
export const SABOTAGE_LOOT_REWARD = 2;

export interface MissionDefinition {
  id: MissionId;
  name: string;
  description: string;
  reward: number;
  isComplete: (p: MissionProgress) => boolean;
}

export const MISSIONS: Record<MissionId, MissionDefinition> = {
  CITIZEN: {
    id: "CITIZEN",
    name: "성실한 시민",
    description: "성공한 복구 3회 이상",
    reward: 5,
    isComplete: (p) => p.successfulRepairs >= 3,
  },
  ALIBI: {
    id: "ALIBI",
    name: "완벽한 알리바이",
    description: "성공한 약탈 2회 이상 + 조사·방해 대상이 된 적 없음",
    reward: 5,
    isComplete: (p) => p.successfulLoots >= 2 && p.timesInvestigated === 0 && p.timesSabotaged === 0,
  },
  DETECTIVE: {
    id: "DETECTIVE",
    name: "명탐정",
    description: "성공한 약탈을 조사로 1회 이상 적발",
    reward: 4,
    isComplete: (p) => p.successfulDetections >= 1,
  },
  IRON_MIND: {
    id: "IRON_MIND",
    name: "강철 멘탈",
    description: "방해로 행동이 무효화된 적 없음",
    reward: 4,
    isComplete: (p) => p.timesSabotaged === 0,
  },
  OPPORTUNIST: {
    id: "OPPORTUNIST",
    name: "기회주의자",
    description: "성공한 복구 2회 이상 + 성공한 약탈 1회 이상",
    reward: 4,
    isComplete: (p) => p.successfulRepairs >= 2 && p.successfulLoots >= 1,
  },
  SNIPER: {
    id: "SNIPER",
    name: "저격수",
    description: "방해로 다른 플레이어의 행동을 1회 이상 무효화",
    reward: 4,
    isComplete: (p) => p.effectiveSabotages >= 1,
  },
};

export function emptyProgress(): MissionProgress {
  return {
    successfulRepairs: 0,
    successfulLoots: 0,
    successfulDetections: 0,
    effectiveSabotages: 0,
    timesInvestigated: 0,
    timesSabotaged: 0,
  };
}

export function disasterDamageFor(round: number): number {
  const dmg = DISASTER_DAMAGE[round - 1];
  if (dmg === undefined) throw new Error(`invalid round ${round}`);
  return dmg;
}
