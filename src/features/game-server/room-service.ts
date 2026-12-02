import { randomBytes, randomInt } from "node:crypto";
import type PocketBase from "pocketbase";
import { ApiError, isNotFound, isUniqueConflict } from "@/lib/api-response";
import { MAX_PLAYERS, MIN_PLAYERS } from "@/features/game-engine/constants";
import type { LobbyState } from "@/types/game";
import { claimSeat, listPlayers, toLobbyPlayer } from "./player-service";
import { toMs, type PlayerRecord, type RoomRecord, type SessionRecord } from "./records";

const STALE_ROOM_MS = 24 * 60 * 60 * 1000;

export async function getRoomByCode(pb: PocketBase, code: string): Promise<RoomRecord> {
  try {
    return await pb.collection("rooms").getFirstListItem<RoomRecord>(pb.filter("code = {:c}", { c: code }));
  } catch (e) {
    if (isNotFound(e)) throw new ApiError(404, "ROOM_NOT_FOUND", "방을 찾을 수 없습니다.");
    throw e;
  }
}

/** Only 10,000 codes exist, so finished or day-old rooms are recycled on collision. */
async function freeStaleCode(pb: PocketBase, code: string): Promise<boolean> {
  const existing = await pb
    .collection("rooms")
    .getFirstListItem<RoomRecord>(pb.filter("code = {:c}", { c: code }))
    .catch(() => null);
  if (!existing) return true;
  if (existing.status === "FINISHED" || Date.now() - toMs(existing.updated) > STALE_ROOM_MS) {
    await pb.collection("rooms").delete(existing.id).catch(() => undefined); // cascades players/sessions/actions
    return true;
  }
  return false;
}

export async function createRoom(pb: PocketBase, nickname: string) {
  for (let attempt = 0; attempt < 10; attempt++) {
    const code = randomInt(0, 10_000).toString().padStart(4, "0");
    let room: RoomRecord;
    try {
      room = await pb.collection("rooms").create<RoomRecord>({
        code,
        status: "LOBBY",
        mission_seed: randomBytes(16).toString("hex"),
      });
    } catch (e) {
      if (!isUniqueConflict(e, "code")) throw e;
      await freeStaleCode(pb, code);
      continue;
    }
    try {
      const { player, token } = await claimSeat(pb, room, nickname, { isHost: true, seats: [1] });
      await pb.collection("rooms").update(room.id, { host_player_id: player.id });
      return { room, player, token };
    } catch (e) {
      await pb.collection("rooms").delete(room.id).catch(() => undefined);
      throw e;
    }
  }
  throw new ApiError(503, "NO_ROOM_CODE", "방 코드를 만들 수 없습니다. 잠시 후 다시 시도하세요.");
}

export async function joinRoom(pb: PocketBase, room: RoomRecord, nickname: string) {
  if (room.status !== "LOBBY") throw new ApiError(409, "GAME_STARTED", "이미 시작된 방입니다.");
  const joined = await claimSeat(pb, room, nickname);
  // start() flips status before reading players, so re-checking here closes the join/start race.
  const fresh = await pb.collection("rooms").getOne<RoomRecord>(room.id);
  if (fresh.status !== "LOBBY") {
    await pb.collection("players").delete(joined.player.id).catch(() => undefined);
    throw new ApiError(409, "GAME_STARTED", "이미 시작된 방입니다.");
  }
  return joined;
}

export async function findSessionForRoom(pb: PocketBase, roomId: string): Promise<SessionRecord | null> {
  return pb
    .collection("sessions")
    .getFirstListItem<SessionRecord>(pb.filter("room_id = {:r}", { r: roomId }))
    .catch((e) => {
      if (isNotFound(e)) return null;
      throw e;
    });
}

export async function getLobbyState(pb: PocketBase, room: RoomRecord, me: PlayerRecord | null): Promise<LobbyState> {
  const players = await listPlayers(pb, room.id);
  const session = room.status === "LOBBY" || !me ? null : await findSessionForRoom(pb, room.id);
  return {
    roomCode: room.code,
    status: room.status,
    players: players.map(toLobbyPlayer),
    me: me ? { playerId: me.id, isReady: me.is_ready, isHost: me.is_host } : null,
    sessionId: session?.id ?? null,
    minPlayers: MIN_PLAYERS,
    maxPlayers: MAX_PLAYERS,
  };
}

export async function setReady(pb: PocketBase, room: RoomRecord, me: PlayerRecord, ready: boolean) {
  if (room.status !== "LOBBY") throw new ApiError(409, "GAME_STARTED", "이미 시작된 방입니다.");
  await pb.collection("players").update(me.id, { is_ready: me.is_host ? true : ready });
}
