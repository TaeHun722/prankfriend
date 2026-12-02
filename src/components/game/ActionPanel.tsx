"use client";
import { Button } from "@/components/ui/Button";
import { useGameStore } from "@/stores/game-store";
import { ACTION_TYPES } from "@/features/game-engine/types";
import type { ActionType, GameState } from "@/types/game";
import { ACTION_LABEL } from "./labels";

export function ActionPanel({ state }: { state: GameState }) {
  const { selectedAction, selectedTarget, submitting, select, selectTarget, submit } = useGameStore();
  const { me, players, session } = state;

  if (session.phase !== "ACTION") return null;
  if (me.hasSubmitted) {
    return (
      <div className="rounded-xl bg-neutral-900 px-4 py-6 text-center">
        <p className="text-lg font-semibold">✅ 제출 완료</p>
        <p className="text-sm text-neutral-400">
          다른 플레이어를 기다리는 중 ({state.public.submittedCount}/{players.length})
        </p>
        {me.myAction && (
          <p className="mt-2 text-xs text-neutral-500">
            내 선택: {ACTION_LABEL[me.myAction.actionType].emoji} {ACTION_LABEL[me.myAction.actionType].name}
            {me.myAction.targetPlayerId && ` → ${players.find((p) => p.id === me.myAction!.targetPlayerId)?.nickname ?? ""}`}
          </p>
        )}
      </div>
    );
  }

  const needsTarget = selectedAction === "INVESTIGATE" || selectedAction === "SABOTAGE";
  const ready = selectedAction && (!needsTarget || selectedTarget);
  const disabled = (a: ActionType) => a === "SABOTAGE" && !me.canSabotage;

  return (
    <section className="flex flex-col gap-3" aria-label="행동 선택">
      <div className="grid grid-cols-2 gap-2">
        {ACTION_TYPES.map((a) => (
          <button
            key={a}
            type="button"
            disabled={disabled(a) || submitting}
            aria-pressed={selectedAction === a}
            onClick={() => select(selectedAction === a ? null : a)}
            className={`min-h-20 rounded-xl border px-3 py-2 text-left transition-colors disabled:opacity-40 ${
              selectedAction === a ? "border-amber-400 bg-amber-500/15" : "border-neutral-700 bg-neutral-900"
            }`}
          >
            <span className="block text-lg font-bold">
              {ACTION_LABEL[a].emoji} {ACTION_LABEL[a].name}
            </span>
            <span className="block text-xs text-neutral-400">{disabled(a) ? "지난 라운드에 사용함" : ACTION_LABEL[a].hint}</span>
          </button>
        ))}
      </div>

      {needsTarget && (
        <div>
          <p className="mb-2 text-sm text-neutral-400">대상 선택</p>
          <div className="flex flex-wrap gap-2">
            {players
              .filter((p) => p.id !== me.playerId)
              .map((p) => (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={selectedTarget === p.id}
                  onClick={() => selectTarget(p.id)}
                  className={`min-h-11 rounded-full border px-4 text-sm ${
                    selectedTarget === p.id ? "border-amber-400 bg-amber-500/15" : "border-neutral-700 bg-neutral-900"
                  }`}
                >
                  {p.nickname}
                </button>
              ))}
          </div>
        </div>
      )}

      <Button disabled={!ready || submitting} onClick={submit}>
        {ready
          ? `${ACTION_LABEL[selectedAction!].emoji} ${ACTION_LABEL[selectedAction!].name}${
              selectedTarget ? ` → ${players.find((p) => p.id === selectedTarget)?.nickname}` : ""
            } 제출 (변경 불가)`
          : "행동을 선택하세요"}
      </Button>
    </section>
  );
}
