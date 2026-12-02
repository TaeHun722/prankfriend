import type PocketBase from "pocketbase";
import { MAX_PLAYERS } from "@/features/game-engine/constants";
import { generateGuestToken } from "@/features/authentication/guest-auth";
import { ApiError, isUniqueConflict } from "@/lib/api-response";
import { nicknameKey } from "@/lib/validation";
import type { LobbyPlayer, PublicPlayer } from "@/types/game";
import type { PlayerRecord, RoomRecord } from "./records";

export async function listPlayers(pb: PocketBase, roomId: string): Promise<PlayerRecord[]> {
  return pb.collection("players").getFullList<PlayerRecord>({
    filter: pb.filter("room_id = {:r}", { r: roomId }),
    sort: "seat_number",
  });
}

export const toPublicPlayer = (p: PlayerRecord): PublicPlayer => ({
  id: p.id,
  nickname: p.nickname,
  seatNumber: p.seat_number,
  isHost: p.is_host,
});

export const toLobbyPlayer = (p: PlayerRecord): LobbyPlayer => ({ ...toPublicPlayer(p), isReady: p.is_ready });

async function nicknameTaken(pb: PocketBase, roomId: string, key: string) {
  const r = await pb.collection("players").getList(1, 1, {
    filter: pb.filter("room_id = {:r} && nickname_key = {:k}", { r: roomId, k: key }),
  });
  return r.totalItems > 0;
}

/**
 * Claims the lowest free seat. The (room_id, seat_number) unique index guarantees
 * at most MAX_PLAYERS rows per room even under concurrent joins.
 */
export async function claimSeat(
  pb: PocketBase,
  room: RoomRecord,
  nickname: string,
  opts: { isHost?: boolean; seats?: number[] } = {},
): Promise<{ player: PlayerRecord; token: string }> {
  const key = nicknameKey(nickname);
  if (await nicknameTaken(pb, room.id, key)) throw new ApiError(409, "NICKNAME_TAKEN", "이미 사용 중인 닉네임입니다.");
  const { token, tokenHash } = generateGuestToken();
  for (const seat of opts.seats ?? Array.from({ length: MAX_PLAYERS }, (_, i) => i + 1)) {
    try {
      const player = await pb.collection("players").create<PlayerRecord>({
        room_id: room.id,
        nickname,
        nickname_key: key,
        seat_number: seat,
        token_hash: tokenHash,
        is_ready: !!opts.isHost,
        is_host: !!opts.isHost,
        score: 0,
        mission_score: 0,
        last_sabotage_round: 0,
      });
      return { player, token };
    } catch (e) {
      if (isUniqueConflict(e, "nickname_key")) throw new ApiError(409, "NICKNAME_TAKEN", "이미 사용 중인 닉네임입니다.");
      if (isUniqueConflict(e, "seat_number")) continue;
      throw e;
    }
  }
  throw new ApiError(409, "ROOM_FULL", "방이 가득 찼습니다.");
}
