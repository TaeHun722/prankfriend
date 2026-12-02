import type PocketBase from "pocketbase";
import { validateAction } from "@/features/game-engine/action-validator";
import { submissionDeadline, type PhaseDurations } from "@/features/game-engine/round-manager";
import type { ActionType } from "@/features/game-engine/types";
import { ApiError, isUniqueConflict } from "@/lib/api-response";
import { listPlayers } from "./player-service";
import { toMs, toPbDate, type ActionRecord, type PlayerRecord, type SessionRecord } from "./records";
import { createPocketBaseResolutionStore, resolveCurrentRound } from "./resolution-service";
import { allSubmitted } from "./session-service";

export async function submitAction(
  pb: PocketBase,
  session: SessionRecord,
  me: PlayerRecord,
  body: { actionType: ActionType; targetPlayerId: string | null },
  durations: PhaseDurations,
  now: number,
) {
  if (session.phase !== "ACTION") throw new ApiError(409, "NOT_ACTION_PHASE", "지금은 행동을 제출할 수 없습니다.");
  if (now > submissionDeadline(toMs(session.phase_ends_at), durations)) {
    throw new ApiError(409, "DEADLINE_PASSED", "행동 제출 시간이 끝났습니다.");
  }
  const players = await listPlayers(pb, session.room_id);
  const v = validateAction({
    actorId: me.id,
    actionType: body.actionType,
    targetPlayerId: body.targetPlayerId,
    round: session.round,
    lastSabotageRound: me.last_sabotage_round,
    playerIds: players.map((p) => p.id),
  });
  if (!v.ok) throw new ApiError(400, v.code, v.message);

  try {
    await pb.collection("actions").create({
      session_id: session.id,
      round: session.round,
      player_id: me.id,
      action_type: body.actionType,
      target_player_id: body.targetPlayerId ?? "",
      submitted_at: toPbDate(now),
    });
  } catch (e) {
    if (!isUniqueConflict(e)) throw e;
    const prev = await pb
      .collection("actions")
      .getFirstListItem<ActionRecord>(
        pb.filter("session_id = {:s} && round = {:r} && player_id = {:p}", { s: session.id, r: session.round, p: me.id }),
      );
    const same = prev.action_type === body.actionType && (prev.target_player_id || null) === body.targetPlayerId;
    if (!same) throw new ApiError(409, "ALREADY_SUBMITTED", "이번 라운드 행동은 이미 제출했습니다.");
    return; // idempotent retry
  }

  // Last submitter settles immediately (same in-process service, no HTTP hop).
  // A failure here must not fail the submission: /advance retries settlement.
  try {
    if (await allSubmitted(pb, session)) {
      await resolveCurrentRound(createPocketBaseResolutionStore(pb), session.id, now, durations);
    }
  } catch (e) {
    console.error("[action] early settlement failed; will be retried by /advance", e);
  }
}
