import type { ActionType } from "./types";

export interface ActionSubmission {
  actorId: string;
  actionType: ActionType;
  targetPlayerId: string | null;
  round: number;
  lastSabotageRound: number;
  /** ids of all players in the actor's session */
  playerIds: readonly string[];
}

export type ValidationResult = { ok: true } | { ok: false; code: string; message: string };

const fail = (code: string, message: string): ValidationResult => ({ ok: false, code, message });

export function validateAction(s: ActionSubmission): ValidationResult {
  const needsTarget = s.actionType === "INVESTIGATE" || s.actionType === "SABOTAGE";
  if (!needsTarget) {
    return s.targetPlayerId ? fail("TARGET_NOT_ALLOWED", "이 행동은 대상을 지정하지 않습니다.") : { ok: true };
  }
  if (!s.targetPlayerId) return fail("TARGET_REQUIRED", "대상을 선택하세요.");
  if (s.targetPlayerId === s.actorId) return fail("SELF_TARGET", "자기 자신은 대상으로 지정할 수 없습니다.");
  if (!s.playerIds.includes(s.targetPlayerId)) return fail("INVALID_TARGET", "이 게임의 플레이어가 아닙니다.");
  if (s.actionType === "SABOTAGE" && s.lastSabotageRound > 0 && s.lastSabotageRound === s.round - 1) {
    return fail("SABOTAGE_COOLDOWN", "방해는 연속 라운드에 사용할 수 없습니다.");
  }
  return { ok: true };
}
