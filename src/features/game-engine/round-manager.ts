import type { GamePhase } from "./types";

export interface PhaseDurations {
  negotiationMs: number;
  actionMs: number;
  resultMs: number;
  actionGraceMs: number;
  settlementBufferMs: number;
}

export interface PhaseState {
  round: number;
  phase: GamePhase;
  phaseEndsAt: number;
}

/** Last moment (server time) an action submission is accepted. */
export function submissionDeadline(phaseEndsAt: number, d: PhaseDurations): number {
  return phaseEndsAt + d.actionGraceMs;
}

export function resolutionStartTime(phaseEndsAt: number, d: PhaseDurations): number {
  return submissionDeadline(phaseEndsAt, d) + d.settlementBufferMs;
}

export type Transition =
  | { kind: "none" }
  | { kind: "phase"; next: PhaseState }
  | { kind: "resolve" };

/**
 * Pure: what `advance` should do now. New deadlines derive from the stored deadline (not `now`),
 * so concurrent callers converge on identical writes.
 */
export function nextTransition(s: PhaseState, now: number, d: PhaseDurations, totalRounds: number): Transition {
  switch (s.phase) {
    case "NEGOTIATION":
      if (now < s.phaseEndsAt) return { kind: "none" };
      return { kind: "phase", next: { round: s.round, phase: "ACTION", phaseEndsAt: s.phaseEndsAt + d.actionMs } };
    case "ACTION":
      return now < resolutionStartTime(s.phaseEndsAt, d) ? { kind: "none" } : { kind: "resolve" };
    case "RESOLVING":
      return { kind: "resolve" }; // recovery of an interrupted settlement
    case "RESULT":
      if (now < s.phaseEndsAt || s.round >= totalRounds) return { kind: "none" };
      return {
        kind: "phase",
        next: { round: s.round + 1, phase: "NEGOTIATION", phaseEndsAt: s.phaseEndsAt + d.negotiationMs },
      };
    case "ENDED":
      return { kind: "none" };
  }
}
