import type { ActionType, GamePhase } from "@/types/game";

export const ACTION_LABEL: Record<ActionType | "PASS", { emoji: string; name: string; hint: string }> = {
  REPAIR: { emoji: "🔧", name: "복구", hint: "내구도 +12 · 점수 +2" },
  LOOT: { emoji: "💰", name: "약탈", hint: "내구도 -10 · 점수 +4" },
  INVESTIGATE: { emoji: "🔍", name: "조사", hint: "대상의 행동 확인 · 약탈 적발 +3" },
  SABOTAGE: { emoji: "🗡️", name: "방해", hint: "대상의 행동 무효화 · 연속 사용 불가" },
  PASS: { emoji: "💤", name: "미제출", hint: "" },
};

export const PHASE_LABEL: Record<GamePhase, string> = {
  NEGOTIATION: "협상 시간",
  ACTION: "행동 선택",
  RESOLVING: "정산 중",
  RESULT: "라운드 결과",
  ENDED: "게임 종료",
};
