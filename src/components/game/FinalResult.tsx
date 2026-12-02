import Link from "next/link";
import type { GameState } from "@/types/game";

export function FinalResult({ state }: { state: GameState }) {
  const survived = state.session.outcome === "SURVIVED";
  return (
    <section className="flex flex-col gap-4" aria-label="최종 결과">
      <div className={`rounded-xl px-4 py-6 text-center ${survived ? "bg-emerald-950/60" : "bg-red-950/60"}`}>
        <p className="text-4xl">{survived ? "🏙️" : "💥"}</p>
        <p className="mt-2 text-2xl font-black">{survived ? "도시 생존!" : "도시 멸망"}</p>
        <p className="text-sm text-neutral-300">
          {survived ? "행동 점수 + 비밀 미션 점수로 우승자를 가립니다." : "모두 패배했습니다. 미션 점수는 지급되지 않습니다."}
        </p>
      </div>
      <ol className="flex flex-col gap-2">
        {state.finalStandings?.map((s, i) => (
          <li
            key={s.playerId}
            className={`rounded-xl border px-4 py-3 ${s.isWinner ? "border-amber-400 bg-amber-500/10" : "border-neutral-800 bg-neutral-900"}`}
          >
            <div className="flex items-center justify-between">
              <span className="font-bold">
                {s.isWinner ? "🏆" : `${i + 1}.`} {s.nickname}
                {s.playerId === state.me.playerId && <span className="text-neutral-500"> (나)</span>}
              </span>
              <span className="font-mono text-xl font-bold">{s.totalScore}</span>
            </div>
            <p className="text-xs text-neutral-400">
              행동 {s.score} + 미션 {s.missionScore} · {s.mission.name} ({s.mission.description})
            </p>
          </li>
        ))}
      </ol>
      <Link href="/" className="min-h-12 rounded-xl bg-neutral-800 px-4 py-3 text-center font-semibold">
        새 게임
      </Link>
    </section>
  );
}
