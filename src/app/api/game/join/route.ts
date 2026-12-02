import { getServerPocketBase } from "@/lib/pocketbase";
import { handler, ok, readJson } from "@/lib/api-response";
import { assertSameOrigin, findAuthedPlayer, rateLimit } from "@/lib/auth";
import { joinBodySchema } from "@/lib/validation";
import { getRoomByCode, joinRoom } from "@/features/game-server/room-service";
import { setGuestCookie } from "@/features/authentication/guest-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = handler(async (req) => {
  assertSameOrigin(req);
  rateLimit(req, "join", 30);
  const { roomCode, nickname } = joinBodySchema.parse(await readJson(req));
  const pb = await getServerPocketBase();
  const room = await getRoomByCode(pb, roomCode);
  const roomUrl = `/lobby/${room.code}`;
  // Already holding a valid seat in this room (reconnect): keep it.
  if (await findAuthedPlayer(pb, req, room)) return ok({ roomCode: room.code, roomUrl, rejoined: true });
  const { token } = await joinRoom(pb, room, nickname);
  const res = ok({ roomCode: room.code, roomUrl, rejoined: false });
  setGuestCookie(res, room.code, token);
  return res;
});
