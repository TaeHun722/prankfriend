"use client";
import { PHASE_LABEL } from "./labels";
import type { GameState } from "@/types/game";

export function RoundTimer({ session, now }: { session: GameState["session"]; now: number }) {
  const left = session.phaseEndsAt ? Math.max(0, Math.ceil((Date.parse(session.phaseEndsAt) - now) / 1000)) : null;
  return (
    <div className="flex items-center justify-between rounded-xl bg-neutral-900 px-4 py-3">
      <div>
        <p className="text-xs text-neutral-500">
          ROUND {Math.min(session.round, session.totalRounds)}/{session.totalRounds}
        </p>
        <p className="font-bold">{PHASE_LABEL[session.phase]}</p>
      </div>
      {left !== null && session.phase !== "RESOLVING" && (
        <p className={`font-mono text-3xl tabular-nums ${left <= 5 ? "text-red-400" : "text-amber-300"}`} aria-live="off">
          {left}s
        </p>
      )}
    </div>
  );
}
