import { getServerPocketBase } from "@/lib/pocketbase";
import { handler, ok } from "@/lib/api-response";
import { findAuthedPlayer } from "@/lib/auth";
import { roomCodeSchema } from "@/lib/validation";
import { getLobbyState, getRoomByCode } from "@/features/game-server/room-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = handler(async (req) => {
  const roomCode = roomCodeSchema.parse(req.nextUrl.searchParams.get("roomCode") ?? "");
  const pb = await getServerPocketBase();
  const room = await getRoomByCode(pb, roomCode);
  const me = await findAuthedPlayer(pb, req, room);
  return ok(await getLobbyState(pb, room, me));
});
