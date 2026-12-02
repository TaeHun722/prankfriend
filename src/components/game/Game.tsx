"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ErrorText } from "@/components/ui/Button";
import { getBrowserPocketBase } from "@/lib/pocketbase-browser";
import { useGameStore } from "@/stores/game-store";
import { ActionPanel } from "./ActionPanel";
import { CityStage } from "./CityStage";
import { FinalResult } from "./FinalResult";
import { MissionCard } from "./MissionCard";
import { PlayerList } from "./PlayerList";
import { RoundResult } from "./RoundResult";
import { RoundTimer } from "./RoundTimer";

const POLL_MS = 4000; // fallback when realtime is down
const ADVANCE_RETRY_MS = 1500;

export function Game({ sessionId }: { sessionId: string }) {
  const { state, error, clockOffset, load, advance } = useGameStore();
  const [now, setNow] = useState(() => Date.now());
  const lastAdvance = useRef(0);

  // Realtime: public session record only, used purely as a "refetch" signal.
  useEffect(() => {
    load(sessionId);
    const pb = getBrowserPocketBase();
    let unsub: (() => Promise<void>) | null = null;
    let cancelled = false;
    pb?.collection("sessions")
      .subscribe(sessionId, () => load(sessionId))
      .then((u) => {
        if (cancelled) void u();
        else unsub = u;
      })
      .catch(() => undefined);
    const poll = setInterval(() => load(sessionId), POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(poll);
      void unsub?.().catch(() => undefined);
    };
  }, [sessionId, load]);

  // Server-time clock; when a deadline passes, ask the server to advance (it decides).
  useEffect(() => {
    const t = setInterval(() => {
      const n = Date.now() + clockOffset;
      setNow(n);
      const at = useGameStore.getState().state?.session.advanceAt;
      if (at && n >= Date.parse(at) && Date.now() - lastAdvance.current > ADVANCE_RETRY_MS) {
        lastAdvance.current = Date.now();
        advance(sessionId);
      }
    }, 250);
    return () => clearInterval(t);
  }, [sessionId, clockOffset, advance]);

  if (!state) {
    return (
      <main className="safe-pad mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-3">
        <p className="text-neutral-400">{error ?? "불러오는 중…"}</p>
        {error && <Link href="/" className="text-amber-400 underline">처음으로</Link>}
      </main>
    );
  }

  const { session } = state;
  return (
    <main className="safe-pad mx-auto flex min-h-dvh max-w-md flex-col gap-3">
      <RoundTimer session={session} now={now} />
      <CityStage integrity={session.cityIntegrity} />
      <PlayerList players={state.players} meId={state.me.playerId} />
      <ErrorText>{error}</ErrorText>

      {session.phase === "ENDED" ? (
        <FinalResult state={state} />
      ) : (
        <>
          {session.phase === "NEGOTIATION" && (
            <div className="rounded-xl bg-neutral-900 px-4 py-5 text-center">
              <p className="text-lg font-semibold">🗣️ 지금 대화하세요</p>
              <p className="text-sm text-neutral-400">이번 라운드 자연재해가 다가옵니다. 누구를 믿을까요?</p>
            </div>
          )}
          {session.phase === "RESOLVING" && (
            <div className="rounded-xl bg-neutral-900 px-4 py-6 text-center text-neutral-300">⏳ 정산 중…</div>
          )}
          {session.phase === "RESULT" && <RoundResult state={state} />}
          <ActionPanel state={state} />
          <div className="mt-auto pt-2">
            <MissionCard me={state.me} />
          </div>
        </>
      )}
    </main>
  );
}
