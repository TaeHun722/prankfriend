import { getServerPocketBase } from "@/lib/pocketbase";
import { handler, ok, readJson } from "@/lib/api-response";
import { assertSameOrigin, requirePlayer } from "@/lib/auth";
import { getPhaseDurations } from "@/lib/game-config";
import { startBodySchema } from "@/lib/validation";
import { getRoomByCode } from "@/features/game-server/room-service";
import { startGame } from "@/features/game-server/session-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = handler(async (req) => {
  assertSameOrigin(req);
  const { roomCode } = startBodySchema.parse(await readJson(req));
  const pb = await getServerPocketBase();
  const room = await getRoomByCode(pb, roomCode);
  const me = await requirePlayer(pb, req, room);
  const session = await startGame(pb, room, me, getPhaseDurations(), Date.now());
  return ok({ sessionId: session.id, gameUrl: `/game/${session.id}` });
});
