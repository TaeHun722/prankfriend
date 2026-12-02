import { MISSIONS } from "./constants";
import { MISSION_IDS, type MissionId, type MissionProgress } from "./types";

export function evaluateMission(missionId: MissionId, progress: MissionProgress): number {
  const m = MISSIONS[missionId];
  return m.isComplete(progress) ? m.reward : 0;
}

/** Deterministic PRNG (mulberry32) so concurrent/retried game starts produce the same assignment. */
export function seededRandom(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: readonly T[], rand: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/**
 * 4~6 players: unique missions. 7~8: all six handed out once, extras duplicated.
 * Player order is shuffled too, so who gets a duplicate is random.
 */
export function assignMissions(playerIds: readonly string[], rand: () => number): Record<string, MissionId> {
  const players = shuffle([...playerIds].sort(), rand);
  const pool = shuffle(MISSION_IDS, rand);
  const extras = shuffle(MISSION_IDS, rand);
  const out: Record<string, MissionId> = {};
  players.forEach((id, i) => {
    out[id] = i < pool.length ? pool[i]! : extras[i - pool.length]!;
  });
  return out;
}
