import type PocketBase from "pocketbase";
import { TOTAL_ROUNDS, emptyProgress } from "@/features/game-engine/constants";
import { resolveRound } from "@/features/game-engine/resolver";
import type { PhaseDurations } from "@/features/game-engine/round-manager";
import type { MissionId, PublicRoundLog, RoundInput, RoundResult } from "@/features/game-engine/types";
import { isNotFound, isUniqueConflict } from "@/lib/api-response";
import { toPbDate, type ActionRecord, type PlayerRecord, type ResolutionRecord, type SessionRecord } from "./records";

/** Immutable settlement input, written together with the resolution record. */
export interface InputSnapshot {
  version: 1;
  sessionId: string;
  roomId: string;
  round: number;
  startedAt: number;
  publicLogsBefore: PublicRoundLog[];
  engine: RoundInput;
}

/** The handful of DB operations settlement needs; lets tests inject failures and races. */
export interface ResolutionStore {
  getSession(id: string): Promise<SessionRecord>;
  listPlayers(roomId: string): Promise<PlayerRecord[]>;
  listActions(sessionId: string, round: number): Promise<ActionRecord[]>;
  findResolution(sessionId: string, round: number): Promise<ResolutionRecord | null>;
  /** must throw something `isConflict` recognises when (session_id, round) already exists */
  createResolution(data: Pick<ResolutionRecord, "session_id" | "round" | "status" | "input_snapshot">): Promise<ResolutionRecord>;
  isConflict(e: unknown): boolean;
  updateResolution(id: string, patch: Partial<ResolutionRecord>): Promise<void>;
  updatePlayer(id: string, patch: Partial<PlayerRecord>): Promise<void>;
  updateSession(id: string, patch: Partial<SessionRecord>): Promise<void>;
  updateRoom(id: string, patch: { status: "FINISHED" }): Promise<void>;
}

export class ResolutionError extends Error {}

export type ResolveOutcome =
  | { status: "skipped"; phase: SessionRecord["phase"] }
  | { status: "completed"; result: RoundResult };

export function buildInputSnapshot(
  session: SessionRecord,
  players: PlayerRecord[],
  actions: ActionRecord[],
  now: number,
): InputSnapshot {
  const byPlayer = new Map(actions.filter((a) => a.round === session.round).map((a) => [a.player_id, a]));
  return {
    version: 1,
    sessionId: session.id,
    roomId: session.room_id,
    round: session.round,
    startedAt: now,
    publicLogsBefore: session.public_logs ?? [],
    engine: {
      round: session.round,
      totalRounds: TOTAL_ROUNDS,
      cityIntegrityBefore: session.city_integrity,
      players: players.map((p) => {
        const a = byPlayer.get(p.id);
        return {
          playerId: p.id,
          missionId: (p.mission_id || "IRON_MIND") as MissionId,
          action: a?.action_type ?? "PASS", // no submission by the deadline → PASS
          targetPlayerId: a?.target_player_id || null,
          scoreBefore: p.score ?? 0,
          progressBefore: p.mission_progress ?? emptyProgress(),
          lastSabotageRound: p.last_sabotage_round ?? 0,
        };
      }),
    },
  };
}

function isSnapshot(v: unknown): v is InputSnapshot {
  const s = v as InputSnapshot | null;
  return !!s && s.version === 1 && typeof s.startedAt === "number" && Array.isArray(s.engine?.players);
}

/**
 * Settles the session's current round. Safe to call any number of times, concurrently,
 * or after a crash mid-way: the first caller claims the round via the unique index and stores
 * the input snapshot; everyone (including later retries) recomputes from that same snapshot and
 * writes absolute values, so re-application converges to the same state.
 */
export async function resolveCurrentRound(
  store: ResolutionStore,
  sessionId: string,
  now: number,
  durations: PhaseDurations,
): Promise<ResolveOutcome> {
  const session = await store.getSession(sessionId);
  if (session.phase !== "ACTION" && session.phase !== "RESOLVING") return { status: "skipped", phase: session.phase };

  let record = await store.findResolution(session.id, session.round);
  if (!record) {
    const [players, actions] = await Promise.all([
      store.listPlayers(session.room_id),
      store.listActions(session.id, session.round),
    ]);
    const input_snapshot = buildInputSnapshot(session, players, actions, now);
    try {
      record = await store.createResolution({ session_id: session.id, round: session.round, status: "processing", input_snapshot });
    } catch (e) {
      if (!store.isConflict(e)) throw e;
      record = await store.findResolution(session.id, session.round);
      if (!record) throw new ResolutionError(`resolution conflict but no record for ${session.id}#${session.round}`);
    }
  }

  const snapshot = record.input_snapshot;
  if (!isSnapshot(snapshot)) {
    console.error("[resolution] missing/invalid input snapshot", { sessionId: session.id, round: session.round, id: record.id });
    throw new ResolutionError("missing input snapshot");
  }

  if (session.phase === "ACTION") await store.updateSession(session.id, { phase: "RESOLVING" });

  const result = (record.result_snapshot as RoundResult | null) ?? resolveRound(snapshot.engine);
  if (!record.result_snapshot) await store.updateResolution(record.id, { result_snapshot: result });

  for (const p of result.players) {
    await store.updatePlayer(p.playerId, {
      score: p.finalActionScore,
      mission_progress: p.missionProgress,
      last_sabotage_round: p.lastSabotageRound,
      ...(p.missionScore !== null ? { mission_score: p.missionScore } : {}),
    });
  }

  const ended = result.nextPhase === "ENDED";
  if (ended) await store.updateRoom(snapshot.roomId, { status: "FINISHED" });

  // session last among the game-state writes: clients only treat RESULT/ENDED as final
  await store.updateSession(session.id, {
    city_integrity: result.cityIntegrityAfter,
    public_logs: [...snapshot.publicLogsBefore, result.log],
    public_action_counts: result.log.actionCounts,
    phase: result.nextPhase,
    phase_ends_at: ended ? "" : toPbDate(snapshot.startedAt + durations.resultMs),
    outcome: result.outcome,
  });

  if (record.status !== "completed") {
    await store.updateResolution(record.id, { status: "completed", completed_at: toPbDate(snapshot.startedAt) });
  }
  return { status: "completed", result };
}

export function createPocketBaseResolutionStore(pb: PocketBase): ResolutionStore {
  return {
    getSession: (id) => pb.collection("sessions").getOne<SessionRecord>(id),
    listPlayers: (roomId) =>
      pb.collection("players").getFullList<PlayerRecord>({ filter: pb.filter("room_id = {:r}", { r: roomId }), sort: "seat_number" }),
    listActions: (sessionId, round) =>
      pb.collection("actions").getFullList<ActionRecord>({
        filter: pb.filter("session_id = {:s} && round = {:r}", { s: sessionId, r: round }),
      }),
    findResolution: (sessionId, round) =>
      pb
        .collection("round_resolutions")
        .getFirstListItem<ResolutionRecord>(pb.filter("session_id = {:s} && round = {:r}", { s: sessionId, r: round }))
        .catch((e) => {
          if (isNotFound(e)) return null;
          throw e;
        }),
    createResolution: (data) => pb.collection("round_resolutions").create<ResolutionRecord>(data),
    isConflict: (e) => isUniqueConflict(e),
    updateResolution: async (id, patch) => void (await pb.collection("round_resolutions").update(id, patch)),
    updatePlayer: async (id, patch) => void (await pb.collection("players").update(id, patch)),
    updateSession: async (id, patch) => void (await pb.collection("sessions").update(id, patch)),
    updateRoom: async (id, patch) => void (await pb.collection("rooms").update(id, patch)),
  };
}

