import type PocketBase from "pocketbase";
import { INITIAL_INTEGRITY, MAX_PLAYERS, MIN_PLAYERS, MISSIONS, TOTAL_ROUNDS, emptyProgress } from "@/features/game-engine/constants";
import { assignMissions, seededRandom } from "@/features/game-engine/mission-evaluator";
import { nextTransition, resolutionStartTime, type PhaseDurations, type PhaseState } from "@/features/game-engine/round-manager";
import type { GamePhase, InvestigationResult, MissionId, RoundResult } from "@/features/game-engine/types";
import { computeStandings } from "@/features/game-engine/victory-checker";
import { ApiError, isNotFound, isUniqueConflict } from "@/lib/api-response";
import type { GameState, MissionView } from "@/types/game";
import { listPlayers, toPublicPlayer } from "./player-service";
import { toMs, toPbDate, type ActionRecord, type PlayerRecord, type ResolutionRecord, type RoomRecord, type SessionRecord } from "./records";
import { createPocketBaseResolutionStore, resolveCurrentRound } from "./resolution-service";
import { findSessionForRoom } from "./room-service";

const missionView = (id: MissionId | ""): MissionView | null => {
  if (!id) return null;
  const { name, description, reward } = MISSIONS[id];
  return { id, name, description, reward };
};

export async function getSessionWithRoom(pb: PocketBase, sessionId: string) {
  try {
    const session = await pb.collection("sessions").getOne<SessionRecord>(sessionId);
    const room = await pb.collection("rooms").getOne<RoomRecord>(session.room_id);
    return { session, room };
  } catch (e) {
    if (isNotFound(e)) throw new ApiError(404, "SESSION_NOT_FOUND", "게임을 찾을 수 없습니다.");
    throw e;
  }
}

export async function startGame(pb: PocketBase, room: RoomRecord, me: PlayerRecord, durations: PhaseDurations, now: number) {
  if (!me.is_host) throw new ApiError(403, "NOT_HOST", "방장만 게임을 시작할 수 있습니다.");
  const existing = await findSessionForRoom(pb, room.id);
  if (existing) return existing;
  if (room.status === "FINISHED") throw new ApiError(409, "GAME_FINISHED", "이미 끝난 방입니다.");

  // Flip status BEFORE reading players so a concurrent join either is seen here or rolls itself back.
  if (room.status === "LOBBY") await pb.collection("rooms").update(room.id, { status: "PLAYING" });
  const players = await listPlayers(pb, room.id);
  const problem =
    players.length < MIN_PLAYERS || players.length > MAX_PLAYERS
      ? `${MIN_PLAYERS}~${MAX_PLAYERS}명이 필요합니다.`
      : players.some((p) => !p.is_ready)
        ? "모든 플레이어가 준비해야 합니다."
        : null;
  if (problem) {
    await pb.collection("rooms").update(room.id, { status: "LOBBY" });
    throw new ApiError(409, "CANNOT_START", problem);
  }

  // Seeded by a server-only secret → duplicate/retried starts write identical missions.
  const missions = assignMissions(players.map((p) => p.id), seededRandom(room.mission_seed));
  for (const p of players) {
    await pb.collection("players").update(p.id, {
      mission_id: missions[p.id],
      score: 0,
      mission_score: 0,
      mission_progress: emptyProgress(),
      last_sabotage_round: 0,
    });
  }
  try {
    return await pb.collection("sessions").create<SessionRecord>({
      room_id: room.id,
      round: 1,
      phase: "NEGOTIATION",
      phase_ends_at: toPbDate(now + durations.negotiationMs),
      city_integrity: INITIAL_INTEGRITY,
      public_logs: [],
      public_action_counts: null,
      outcome: "ONGOING",
    });
  } catch (e) {
    if (!isUniqueConflict(e)) throw e;
    const s = await findSessionForRoom(pb, room.id);
    if (!s) throw e;
    return s;
  }
}

const PHASE_ORDER: Record<GamePhase, number> = { NEGOTIATION: 0, ACTION: 1, RESOLVING: 2, RESULT: 3, ENDED: 9 };
const step = (round: number, phase: GamePhase) => round * 10 + PHASE_ORDER[phase];

/**
 * One idempotent step of the game clock. The client only *suggests* advancing; the decision is
 * made from server time and DB state. Returns the session after the step.
 */
export async function advanceSession(pb: PocketBase, sessionId: string, durations: PhaseDurations, now: number) {
  const session = await pb.collection("sessions").getOne<SessionRecord>(sessionId);
  const state: PhaseState = { round: session.round, phase: session.phase, phaseEndsAt: toMs(session.phase_ends_at) };
  let t = nextTransition(state, now, durations, TOTAL_ROUNDS);

  // Early settlement if everyone already submitted (recovers a failed trigger in /action).
  if (t.kind === "none" && session.phase === "ACTION" && (await allSubmitted(pb, session))) t = { kind: "resolve" };

  if (t.kind === "resolve") {
    await resolveCurrentRound(createPocketBaseResolutionStore(pb), session.id, now, durations);
  } else if (t.kind === "phase") {
    // shortcut: read-then-write, not a DB compare-and-swap. A stale write can only move the clock
    // back to a state whose deadline already passed, which the next advance re-applies identically.
    const fresh = await pb.collection("sessions").getOne<SessionRecord>(sessionId);
    if (step(fresh.round, fresh.phase) < step(t.next.round, t.next.phase)) {
      await pb.collection("sessions").update(sessionId, {
        round: t.next.round,
        phase: t.next.phase,
        phase_ends_at: toPbDate(t.next.phaseEndsAt),
      });
    }
  }
  return pb.collection("sessions").getOne<SessionRecord>(sessionId);
}

export async function allSubmitted(pb: PocketBase, session: SessionRecord): Promise<boolean> {
  const [players, actions] = await Promise.all([
    pb.collection("players").getList(1, 1, { filter: pb.filter("room_id = {:r}", { r: session.room_id }) }),
    pb.collection("actions").getList(1, 1, {
      filter: pb.filter("session_id = {:s} && round = {:r}", { s: session.id, r: session.round }),
    }),
  ]);
  return players.totalItems > 0 && actions.totalItems >= players.totalItems;
}

function advanceAt(session: SessionRecord, durations: PhaseDurations, now: number): number | null {
  const ends = toMs(session.phase_ends_at);
  switch (session.phase) {
    case "NEGOTIATION":
      return ends;
    case "ACTION":
      return resolutionStartTime(ends, durations);
    case "RESOLVING":
      return now;
    case "RESULT":
      return session.round >= TOTAL_ROUNDS ? null : ends;
    case "ENDED":
      return null;
  }
}

export async function buildGameState(
  pb: PocketBase,
  session: SessionRecord,
  room: RoomRecord,
  me: PlayerRecord,
  durations: PhaseDurations,
  now: number,
): Promise<GameState> {
  const [players, roundActions, resolutions] = await Promise.all([
    listPlayers(pb, room.id),
    pb.collection("actions").getFullList<ActionRecord>({
      filter: pb.filter("session_id = {:s} && round = {:r}", { s: session.id, r: session.round }),
      fields: "player_id,action_type,target_player_id",
    }),
    pb.collection("round_resolutions").getFullList<ResolutionRecord>({
      filter: pb.filter("session_id = {:s} && status = 'completed'", { s: session.id }),
      sort: "round",
    }),
  ]);

  const revealed = (round: number) => round < session.round || session.phase === "RESULT" || session.phase === "ENDED";
  const investigationResults: InvestigationResult[] = resolutions
    .filter((r) => revealed(r.round))
    .map((r) => (r.result_snapshot as RoundResult | null)?.players.find((p) => p.playerId === me.id)?.investigation)
    .filter((x): x is InvestigationResult => !!x);

  const mine = roundActions.find((a) => a.player_id === me.id);
  const ended = session.phase === "ENDED";
  const at = advanceAt(session, durations, now);

  return {
    serverNow: new Date(now).toISOString(),
    roomCode: room.code,
    session: {
      id: session.id,
      round: session.round,
      totalRounds: TOTAL_ROUNDS,
      phase: session.phase,
      phaseEndsAt: session.phase_ends_at ? new Date(toMs(session.phase_ends_at)).toISOString() : null,
      advanceAt: at === null ? null : new Date(at).toISOString(),
      cityIntegrity: session.city_integrity,
      outcome: session.outcome,
    },
    players: players.map(toPublicPlayer),
    public: {
      submittedCount: roundActions.length,
      actionCounts: session.public_action_counts,
      publicLogs: session.public_logs ?? [],
    },
    me: {
      playerId: me.id,
      mission: missionView(me.mission_id),
      score: me.score,
      missionScore: me.mission_score,
      hasSubmitted: !!mine,
      myAction: mine ? { actionType: mine.action_type, targetPlayerId: mine.target_player_id || null } : null,
      canSabotage: !(me.last_sabotage_round > 0 && me.last_sabotage_round === session.round - 1),
      missionProgress: me.mission_progress ?? emptyProgress(),
      investigationResults,
    },
    finalStandings: ended
      ? computeStandings(
          players.map((p) => ({
            playerId: p.id,
            score: p.score,
            missionId: (p.mission_id || "IRON_MIND") as MissionId,
            progress: p.mission_progress ?? emptyProgress(),
          })),
          session.outcome,
        ).map((s) => ({
          playerId: s.playerId,
          nickname: players.find((p) => p.id === s.playerId)!.nickname,
          score: s.score,
          missionScore: s.missionScore,
          totalScore: s.totalScore,
          mission: missionView(s.missionId)!,
          isWinner: s.isWinner,
        }))
      : null,
  };
}
