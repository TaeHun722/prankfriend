"use client";
import { useEffect, useRef } from "react";
import { useGameStore } from "@/stores/game-store";
import type { GameState } from "@/types/game";

const HOLD_MS = 450;

export function MissionCard({ me }: { me: GameState["me"] }) {
  const open = useGameStore((s) => s.missionOpen);
  const setOpen = useGameStore((s) => s.setMissionOpen);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const begin = () => {
    if (timer.current) return;
    timer.current = setTimeout(() => setOpen(true), HOLD_MS);
  };
  const end = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setOpen(false);
  };

  useEffect(() => {
    const hide = () => end();
    const onVis = () => document.hidden && end();
    window.addEventListener("blur", hide);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("blur", hide);
      document.removeEventListener("visibilitychange", onVis);
      end();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <button
      type="button"
      className="w-full touch-none select-none rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-4 text-left [-webkit-touch-callout:none]"
      onPointerDown={begin}
      onPointerUp={end}
      onPointerCancel={end}
      onPointerLeave={end}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if ((e.key === " " || e.key === "Enter") && !e.repeat) {
          e.preventDefault();
          begin();
        }
      }}
      onKeyUp={(e) => (e.key === " " || e.key === "Enter") && end()}
      onBlur={end}
      aria-label="내 비밀 미션. 길게 누르고 있는 동안만 표시됩니다."
    >
      {open && me.mission ? (
        <span className="block" aria-live="polite">
          <span className="block text-xs text-amber-400">비밀 미션 · +{me.mission.reward}점</span>
          <span className="block text-lg font-bold">{me.mission.name}</span>
          <span className="block text-sm text-neutral-300">{me.mission.description}</span>
          <span className="mt-1 block text-xs text-neutral-500">
            복구 {me.missionProgress.successfulRepairs} · 약탈 {me.missionProgress.successfulLoots} · 적발 {me.missionProgress.successfulDetections} · 방해 성공{" "}
            {me.missionProgress.effectiveSabotages} · 조사당함 {me.missionProgress.timesInvestigated} · 방해당함 {me.missionProgress.timesSabotaged}
          </span>
          <span className="mt-1 block text-xs text-neutral-500">내 행동 점수 {me.score}</span>
        </span>
      ) : (
        <span className="block text-center">
          <span className="block font-semibold">🔒 내 비밀 미션 보기</span>
          <span className="block text-xs text-neutral-500">(길게 눌러 확인)</span>
        </span>
      )}
    </button>
  );
}
