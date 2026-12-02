import type { NextRequest } from "next/server";
import type PocketBase from "pocketbase";
import { hashesEqual, readGuestTokenHash } from "@/features/authentication/guest-auth";
import type { PlayerRecord, RoomRecord } from "@/features/game-server/records";
import { ApiError, isNotFound } from "./api-response";

/** CSRF defence for cookie-authenticated mutations. */
export function assertSameOrigin(req: NextRequest) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!origin) {
    if (req.headers.get("sec-fetch-site") === "same-origin") return;
    throw new ApiError(403, "BAD_ORIGIN", "허용되지 않은 요청입니다.");
  }
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new ApiError(403, "BAD_ORIGIN", "허용되지 않은 요청입니다.");
  }
  if (!host || originHost !== host) throw new ApiError(403, "BAD_ORIGIN", "허용되지 않은 요청입니다.");
}

// shortcut: in-memory fixed window per process; use a shared store (Redis etc.) when running several instances.
const hits = new Map<string, { count: number; resetAt: number }>();
export function rateLimit(req: NextRequest, bucket: string, limit = 20, windowMs = 60_000) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
  const key = `${bucket}:${ip}`;
  const now = Date.now();
  const entry = hits.get(key);
  if (!entry || entry.resetAt <= now) {
    if (hits.size > 10_000) hits.clear();
    hits.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }
  if (++entry.count > limit) throw new ApiError(429, "RATE_LIMITED", "요청이 너무 많습니다. 잠시 후 다시 시도하세요.");
}

/** Cookie → hash → player lookup → same-room check. Returns null instead of throwing. */
export async function findAuthedPlayer(pb: PocketBase, req: NextRequest, room: RoomRecord): Promise<PlayerRecord | null> {
  const hash = readGuestTokenHash(req, room.code);
  if (!hash) return null;
  try {
    const player = await pb
      .collection("players")
      .getFirstListItem<PlayerRecord>(pb.filter("token_hash = {:h}", { h: hash }));
    if (!hashesEqual(player.token_hash, hash) || player.room_id !== room.id) return null;
    return player;
  } catch (e) {
    if (isNotFound(e)) return null;
    throw e;
  }
}

export async function requirePlayer(pb: PocketBase, req: NextRequest, room: RoomRecord): Promise<PlayerRecord> {
  const player = await findAuthedPlayer(pb, req, room);
  if (!player) throw new ApiError(401, "UNAUTHORIZED", "이 방의 참가자가 아닙니다.");
  return player;
}
