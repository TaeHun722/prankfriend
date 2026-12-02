import type { GameState } from "@/types/game";
import { ACTION_LABEL } from "./labels";

/** Public stats only: counts per action, never who did what. */
export function RoundResult({ state }: { state: GameState }) {
  const log = state.public.publicLogs.at(-1);
  if (!log) return null;
  const myInvestigation = state.me.investigationResults.find((r) => r.round === log.round);
  const nick = (id: string) => state.players.find((p) => p.id === id)?.nickname ?? "?";
  const net = log.integrityAfter - log.integrityBefore;
  return (
    <section className="flex flex-col gap-3 rounded-xl bg-neutral-900 px-4 py-4" aria-label="라운드 결과">
      <p className="font-bold">Round {log.round} 결과</p>
      <p className="text-sm text-neutral-300">
        🌪️ 자연재해 -{log.disasterDamage} · 내구도 {Math.max(0, log.integrityBefore)} → {Math.max(0, log.integrityAfter)} ({net >= 0 ? "+" : ""}
        {net})
      </p>
      <ul className="grid grid-cols-5 gap-1 text-center">
        {(["REPAIR", "LOOT", "INVESTIGATE", "SABOTAGE", "PASS"] as const).map((a) => (
          <li key={a} className="rounded-lg bg-neutral-800 py-2">
            <span className="block text-xl">{ACTION_LABEL[a].emoji}</span>
            <span className="block text-[11px] text-neutral-400">{ACTION_LABEL[a].name}</span>
            <span className="block font-mono text-lg font-bold">{log.actionCounts[a]}</span>
          </li>
        ))}
      </ul>
      {myInvestigation && (
        <p className="rounded-lg bg-sky-950/60 px-3 py-2 text-sm text-sky-200">
          🔍 나만 아는 정보: <b>{nick(myInvestigation.targetPlayerId)}</b>의 이번 행동은{" "}
          <b>
            {ACTION_LABEL[myInvestigation.observedAction].emoji} {ACTION_LABEL[myInvestigation.observedAction].name}
          </b>
          였습니다.
        </p>
      )}
      <p className="text-xs text-neutral-500">내 행동 점수: {state.me.score}</p>
    </section>
  );
}
