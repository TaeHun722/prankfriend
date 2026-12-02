import type { GameOutcome, GamePhase, MissionId, MissionProgress, ActionCounts, PublicRoundLog } from "@/features/game-engine/types";

export interface RoomRecord {
  id: string;
  code: string;
  status: "LOBBY" | "PLAYING" | "FINISHED";
  host_player_id: string;
  mission_seed: string;
  updated: string;
}

export interface PlayerRecord {
  id: string;
  room_id: string;
  nickname: string;
  nickname_key: string;
  seat_number: number;
  token_hash: string;
  is_ready: boolean;
  is_host: boolean;
  mission_id: MissionId | "";
  score: number;
  mission_score: number;
  mission_progress: MissionProgress | null;
  last_sabotage_round: number;
}

export interface SessionRecord {
  id: string;
  room_id: string;
  round: number;
  phase: GamePhase;
  phase_ends_at: string;
  city_integrity: number;
  public_logs: PublicRoundLog[] | null;
  public_action_counts: ActionCounts | null;
  outcome: GameOutcome;
}

export interface ActionRecord {
  id: string;
  session_id: string;
  round: number;
  player_id: string;
  action_type: "REPAIR" | "LOOT" | "INVESTIGATE" | "SABOTAGE";
  target_player_id: string;
  submitted_at: string;
}

export interface ResolutionRecord {
  id: string;
  session_id: string;
  round: number;
  status: "processing" | "completed";
  input_snapshot: unknown;
  result_snapshot: unknown;
  completed_at: string;
}

/** PocketBase date strings look like "2026-12-02 12:00:30.000Z". */
export const toMs = (pbDate: string) => (pbDate ? Date.parse(pbDate.replace(" ", "T")) : NaN);
export const toPbDate = (ms: number) => new Date(ms).toISOString().replace("T", " ");
