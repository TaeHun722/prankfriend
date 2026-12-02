import { getServerPocketBase } from "@/lib/pocketbase";
import { handler, ok, readJson } from "@/lib/api-response";
import { assertSameOrigin, requirePlayer } from "@/lib/auth";
import { readyBodySchema } from "@/lib/validation";
import { getRoomByCode, setReady } from "@/features/game-server/room-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = handler(async (req) => {
  assertSameOrigin(req);
  const { roomCode, ready } = readyBodySchema.parse(await readJson(req));
  const pb = await getServerPocketBase();
  const room = await getRoomByCode(pb, roomCode);
  const me = await requirePlayer(pb, req, room);
  await setReady(pb, room, me, ready);
  return ok({ ok: true });
});
