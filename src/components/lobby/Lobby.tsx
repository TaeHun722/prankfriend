"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, ErrorText } from "@/components/ui/Button";
import { useLobbyStore } from "@/stores/lobby-store";

export function Lobby({ roomCode }: { roomCode: string }) {
  const router = useRouter();
  const { lobby, error, busy, load, join, setReady, start } = useLobbyStore();
  const [nickname, setNickname] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    load(roomCode);
    const t = setInterval(() => load(roomCode), 2000);
    return () => clearInterval(t);
  }, [roomCode, load]);

  useEffect(() => {
    if (lobby?.sessionId && lobby.roomCode === roomCode) router.replace(`/game/${lobby.sessionId}`);
  }, [lobby, roomCode, router]);

  if (!lobby || lobby.roomCode !== roomCode) {
    return (
      <main className="safe-pad mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4">
        <p className="text-center text-neutral-400">{error ?? "불러오는 중…"}</p>
        {error && <Button variant="secondary" onClick={() => router.push("/")}>처음으로</Button>}
      </main>
    );
  }

  const { players, me, minPlayers, maxPlayers } = lobby;
  const readyCount = players.filter((p) => p.isReady).length;
  const canStart = me?.isHost && players.length >= minPlayers && readyCount === players.length;
  const slots = Array.from({ length: maxPlayers }, (_, i) => players.find((p) => p.seatNumber === i + 1) ?? null);

  async function copyLink() {
    const url = `${location.origin}/lobby/${roomCode}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      prompt("초대 링크를 복사하세요", url);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <main className="safe-pad mx-auto flex min-h-dvh max-w-md flex-col gap-5">
      <header className="text-center">
        <p className="text-xs tracking-widest text-neutral-500">ROOM CODE</p>
        <p className="text-5xl font-black tracking-[0.3em] text-amber-400">{roomCode}</p>
        <Button variant="ghost" className="mt-1 text-sm" onClick={copyLink}>
          {copied ? "✅ 복사됨" : "🔗 초대 링크 복사"}
        </Button>
      </header>

      <section aria-label="참가자">
        <p className="mb-2 text-sm text-neutral-400">
          참가 {players.length}/{maxPlayers} · 준비 {readyCount}/{players.length} · 최소 {minPlayers}명
        </p>
        <ul className="grid grid-cols-2 gap-2">
          {slots.map((p, i) => (
            <li
              key={i}
              className={`flex min-h-14 items-center justify-between rounded-xl border px-3 ${
                p ? "border-neutral-700 bg-neutral-900" : "border-dashed border-neutral-800 text-neutral-600"
              }`}
            >
              {p ? (
                <>
                  <span className="truncate">
                    {p.isHost && "👑 "}
                    {p.nickname}
                    {p.id === me?.playerId && <span className="text-neutral-500"> (나)</span>}
                  </span>
                  <span className={`text-xs ${p.isReady ? "text-emerald-400" : "text-neutral-500"}`}>{p.isReady ? "준비" : "대기"}</span>
                </>
              ) : (
                <span className="text-sm">빈 자리</span>
              )}
            </li>
          ))}
        </ul>
      </section>

      <div className="mt-auto flex flex-col gap-3">
        <ErrorText>{error}</ErrorText>
        {!me ? (
          lobby.status === "LOBBY" ? (
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                join(roomCode, nickname);
              }}
            >
              <input
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                maxLength={12}
                aria-label="닉네임"
                placeholder="닉네임"
                className="min-h-12 w-0 flex-1 rounded-xl border border-neutral-700 bg-neutral-900 px-4 outline-none focus:border-amber-400"
              />
              <Button type="submit" disabled={!nickname.trim() || busy}>
                참가
              </Button>
            </form>
          ) : (
            <p className="text-center text-neutral-400">이미 시작된 게임입니다.</p>
          )
        ) : me.isHost ? (
          <Button
            disabled={!canStart || busy}
            onClick={async () => {
              const id = await start(roomCode);
              if (id) router.replace(`/game/${id}`);
            }}
          >
            {canStart ? "게임 시작" : `모두 준비하면 시작 (${minPlayers}명 이상)`}
          </Button>
        ) : (
          <Button variant={me.isReady ? "secondary" : "primary"} disabled={busy} onClick={() => setReady(roomCode, !me.isReady)}>
            {me.isReady ? "준비 취소" : "준비 완료"}
          </Button>
        )}
      </div>
    </main>
  );
}
