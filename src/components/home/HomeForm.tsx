"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, ErrorText } from "@/components/ui/Button";
import { api } from "@/lib/api-client";

export function HomeForm() {
  const router = useRouter();
  const [nickname, setNickname] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function go(path: string, body: object) {
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ roomUrl: string }>(path, body);
      router.push(r.roomUrl);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  const nickOk = nickname.trim().length > 0;
  return (
    <div className="flex flex-col gap-4">
      <label className="flex flex-col gap-2">
        <span className="text-sm text-neutral-300">닉네임</span>
        <input
          value={nickname}
          onChange={(e) => setNickname(e.target.value)}
          maxLength={12}
          autoComplete="nickname"
          placeholder="최대 12자"
          className="min-h-12 rounded-xl border border-neutral-700 bg-neutral-900 px-4 text-lg outline-none focus:border-amber-400"
        />
      </label>
      <Button disabled={!nickOk || busy} onClick={() => go("/api/game/create", { nickname })}>
        방 만들기
      </Button>
      <div className="flex items-center gap-3 text-xs text-neutral-500">
        <span className="h-px flex-1 bg-neutral-800" />또는<span className="h-px flex-1 bg-neutral-800" />
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          go("/api/game/join", { roomCode: code, nickname });
        }}
      >
        <input
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 4))}
          inputMode="numeric"
          aria-label="방 코드"
          placeholder="방 코드 4자리"
          className="min-h-12 w-0 flex-1 rounded-xl border border-neutral-700 bg-neutral-900 px-4 text-center text-lg tracking-[0.4em] outline-none focus:border-amber-400"
        />
        <Button type="submit" variant="secondary" disabled={!nickOk || code.length !== 4 || busy}>
          참가하기
        </Button>
      </form>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}
