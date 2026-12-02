import { getServerPocketBase } from "@/lib/pocketbase";
import { handler, ok, readJson } from "@/lib/api-response";
import { assertSameOrigin, requirePlayer } from "@/lib/auth";
import { getPhaseDurations } from "@/lib/game-config";
import { sessionBodySchema } from "@/lib/validation";
import { advanceSession, getSessionWithRoom } from "@/features/game-server/session-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = handler(async (req) => {
  assertSameOrigin(req);
  const { sessionId } = sessionBodySchema.parse(await readJson(req));
  const pb = await getServerPocketBase();
  const { room } = await getSessionWithRoom(pb, sessionId);
  await requirePlayer(pb, req, room);
  const s = await advanceSession(pb, sessionId, getPhaseDurations(), Date.now());
  return ok({ round: s.round, phase: s.phase });
});
