import type { PhaseDurations } from "@/features/game-engine/round-manager";

function num(name: string, fallback: number): number {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && v >= 0 ? v : fallback;
}

export function getPhaseDurations(): PhaseDurations {
  return {
    negotiationMs: num("VEIL_NEGOTIATION_SECONDS", 60) * 1000,
    actionMs: num("VEIL_ACTION_SECONDS", 30) * 1000,
    resultMs: num("VEIL_RESULT_SECONDS", 8) * 1000,
    actionGraceMs: num("VEIL_ACTION_GRACE_MS", 1000),
    settlementBufferMs: num("VEIL_SETTLEMENT_BUFFER_MS", 1500),
  };
}
