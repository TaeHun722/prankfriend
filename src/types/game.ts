// API response shapes shared between route handlers and client components.
import type {
  ActionCounts,
  ActionType,
  GameOutcome,
  GamePhase,
  InvestigationResult,
  MissionId,
  MissionProgress,
  PublicRoundLog,
} from "@/features/game-engine/types";

export type { ActionCounts, ActionType, GameOutcome, GamePhase, MissionId, MissionProgress, PublicRoundLog };

export interface ApiErrorBody {
  error: { code: string; message: string };
}

export interface PublicPlayer {
  id: string;
  nickname: string;
  seatNumber: number;
  isHost: boolean;
}

export interface LobbyPlayer extends PublicPlayer {
  isReady: boolean;
}

export interface LobbyState {
  roomCode: string;
  status: "LOBBY" | "PLAYING" | "FINISHED";
  players: LobbyPlayer[];
  me: { playerId: string; isReady: boolean; isHost: boolean } | null;
  sessionId: string | null;
  minPlayers: number;
  maxPlayers: number;
}

export interface MissionView {
  id: MissionId;
  name: string;
  description: string;
  reward: number;
}

export interface FinalStanding {
  playerId: string;
  nickname: string;
  score: number;
  missionScore: number;
  totalScore: number;
  mission: MissionView;
  isWinner: boolean;
}

export interface GameState {
  serverNow: string;
  roomCode: string;
  session: {
    id: string;
    round: number;
    totalRounds: number;
    phase: GamePhase;
    phaseEndsAt: string | null;
    /** when clients should call /advance (server time); null if nothing pending */
    advanceAt: string | null;
    cityIntegrity: number;
    outcome: GameOutcome;
  };
  players: PublicPlayer[];
  public: {
    submittedCount: number;
    actionCounts: ActionCounts | null;
    publicLogs: PublicRoundLog[];
  };
  me: {
    playerId: string;
    mission: MissionView | null;
    score: number;
    missionScore: number;
    hasSubmitted: boolean;
    myAction: { actionType: ActionType; targetPlayerId: string | null } | null;
    canSabotage: boolean;
    missionProgress: MissionProgress;
    investigationResults: InvestigationResult[];
  };
  finalStandings: FinalStanding[] | null;
}
