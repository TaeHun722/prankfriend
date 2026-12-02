"use client";
import { create } from "zustand";
import { api } from "@/lib/api-client";
import type { ActionType, GameState } from "@/types/game";

interface GameStore {
  state: GameState | null;
  /** serverNow - Date.now(), so timers follow server time */
  clockOffset: number;
  error: string | null;
  submitting: boolean;
  selectedAction: ActionType | null;
  selectedTarget: string | null;
  missionOpen: boolean;
  load: (sessionId: string) => Promise<void>;
  advance: (sessionId: string) => Promise<void>;
  select: (action: ActionType | null) => void;
  selectTarget: (id: string | null) => void;
  submit: () => Promise<void>;
  setMissionOpen: (open: boolean) => void;
}

let loadSeq = 0;

export const useGameStore = create<GameStore>((set, get) => ({
  state: null,
  clockOffset: 0,
  error: null,
  submitting: false,
  selectedAction: null,
  selectedTarget: null,
  missionOpen: false,
  load: async (sessionId) => {
    const seq = ++loadSeq;
    try {
      const state = await api<GameState>(`/api/game/state?sessionId=${sessionId}`);
      if (seq !== loadSeq) return; // a newer load already landed
      const prev = get().state;
      const newRound = !prev || prev.session.round !== state.session.round || prev.session.phase !== state.session.phase;
      set({
        state,
        clockOffset: Date.parse(state.serverNow) - Date.now(),
        error: null,
        ...(newRound && state.session.phase !== "ACTION" ? { selectedAction: null, selectedTarget: null } : {}),
      });
    } catch (e) {
      if (seq === loadSeq) set({ error: (e as Error).message });
    }
  },
  advance: async (sessionId) => {
    await api("/api/game/advance", { sessionId }).catch(() => undefined);
    await get().load(sessionId);
  },
  select: (action) => set({ selectedAction: action, selectedTarget: null }),
  selectTarget: (id) => set({ selectedTarget: id }),
  submit: async () => {
    const { state, selectedAction, selectedTarget } = get();
    if (!state || !selectedAction) return;
    set({ submitting: true, error: null });
    try {
      await api("/api/game/action", {
        sessionId: state.session.id,
        actionType: selectedAction,
        targetPlayerId: selectedTarget,
      });
      await get().load(state.session.id);
    } catch (e) {
      set({ error: (e as Error).message });
    } finally {
      set({ submitting: false });
    }
  },
  setMissionOpen: (open) => set({ missionOpen: open }),
}));
