import { getServerPocketBase } from "@/lib/pocketbase";
import { handler, ok, readJson } from "@/lib/api-response";
import { assertSameOrigin, rateLimit } from "@/lib/auth";
import { createBodySchema } from "@/lib/validation";
import { createRoom } from "@/features/game-server/room-service";
import { setGuestCookie } from "@/features/authentication/guest-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = handler(async (req) => {
  assertSameOrigin(req);
  rateLimit(req, "create", 10);
  const { nickname } = createBodySchema.parse(await readJson(req));
  const pb = await getServerPocketBase();
  const { room, token } = await createRoom(pb, nickname);
  const res = ok({ roomCode: room.code, roomUrl: `/lobby/${room.code}` });
  setGuestCookie(res, room.code, token);
  return res;
});
