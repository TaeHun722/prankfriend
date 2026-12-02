"use client";
import { create } from "zustand";
import { api } from "@/lib/api-client";
import type { LobbyState } from "@/types/game";

interface LobbyStore {
  lobby: LobbyState | null;
  error: string | null;
  busy: boolean;
  load: (roomCode: string) => Promise<void>;
  join: (roomCode: string, nickname: string) => Promise<void>;
  setReady: (roomCode: string, ready: boolean) => Promise<void>;
  start: (roomCode: string) => Promise<string | null>;
}

export const useLobbyStore = create<LobbyStore>((set, get) => {
  const run = async <T>(fn: () => Promise<T>): Promise<T | null> => {
    set({ busy: true, error: null });
    try {
      return await fn();
    } catch (e) {
      set({ error: (e as Error).message });
      return null;
    } finally {
      set({ busy: false });
    }
  };
  return {
    lobby: null,
    error: null,
    busy: false,
    load: async (roomCode) => {
      try {
        set({ lobby: await api<LobbyState>(`/api/game/lobby?roomCode=${roomCode}`) });
      } catch (e) {
        set({ error: (e as Error).message });
      }
    },
    join: async (roomCode, nickname) => {
      await run(() => api("/api/game/join", { roomCode, nickname }));
      await get().load(roomCode);
    },
    setReady: async (roomCode, ready) => {
      await run(() => api("/api/game/ready", { roomCode, ready }));
      await get().load(roomCode);
    },
    start: async (roomCode) => {
      const r = await run(() => api<{ sessionId: string }>("/api/game/start", { roomCode }));
      return r?.sessionId ?? null;
    },
  };
});
