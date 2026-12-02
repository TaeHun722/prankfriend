export const ACTION_TYPES = ["REPAIR", "LOOT", "INVESTIGATE", "SABOTAGE"] as const;
export type ActionType = (typeof ACTION_TYPES)[number];
/** PASS is never submitted by a client; the server assigns it to players who did not submit in time. */
export type ResolvedActionType = ActionType | "PASS";

export const MISSION_IDS = ["CITIZEN", "ALIBI", "DETECTIVE", "IRON_MIND", "OPPORTUNIST", "SNIPER"] as const;
export type MissionId = (typeof MISSION_IDS)[number];

export type GamePhase = "NEGOTIATION" | "ACTION" | "RESOLVING" | "RESULT" | "ENDED";
export type GameOutcome = "ONGOING" | "SURVIVED" | "DESTROYED";

export type ActionCounts = Record<ResolvedActionType, number>;

export interface MissionProgress {
  successfulRepairs: number;
  successfulLoots: number;
  /** successful (un-sabotaged) LOOTs this player caught by investigating */
  successfulDetections: number;
  /** times this player's SABOTAGE actually nullified someone's action */
  effectiveSabotages: number;
  /** times an un-sabotaged INVESTIGATE targeted this player */
  timesInvestigated: number;
  /** times this player's own action was nullified by SABOTAGE */
  timesSabotaged: number;
}

export interface PlayerRoundInput {
  playerId: string;
  missionId: MissionId;
  action: ResolvedActionType;
  targetPlayerId: string | null;
  scoreBefore: number;
  progressBefore: MissionProgress;
  lastSabotageRound: number;
}

export interface PublicRoundLog {
  round: number;
  disasterDamage: number;
  integrityBefore: number;
  integrityAfter: number;
  actionCounts: ActionCounts;
}

export interface RoundInput {
  round: number;
  totalRounds: number;
  cityIntegrityBefore: number;
  players: PlayerRoundInput[];
}

export interface InvestigationResult {
  round: number;
  targetPlayerId: string;
  observedAction: ResolvedActionType;
}

export interface PlayerRoundResult {
  playerId: string;
  /** absolute values: safe to re-apply */
  finalActionScore: number;
  scoreDelta: number;
  missionProgress: MissionProgress;
  lastSabotageRound: number;
  nullified: boolean;
  investigation: InvestigationResult | null;
  /** set only when the game ended this round (0 if the city was destroyed) */
  missionScore: number | null;
}

export interface RoundResult {
  round: number;
  log: PublicRoundLog;
  cityIntegrityAfter: number;
  outcome: GameOutcome;
  nextPhase: "RESULT" | "ENDED";
  players: PlayerRoundResult[];
}
