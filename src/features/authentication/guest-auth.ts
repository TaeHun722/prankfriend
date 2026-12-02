import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Raw token goes only into the HttpOnly cookie; the DB stores the hash. */
export function generateGuestToken(): { token: string; tokenHash: string } {
  const token = randomBytes(32).toString("hex");
  return { token, tokenHash: hashToken(token) };
}

export const guestCookieName = (roomCode: string) => `veil_guest_${roomCode}`;

export function setGuestCookie(res: NextResponse, roomCode: string, token: string) {
  res.cookies.set(guestCookieName(roomCode), token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

/** Returns the token hash from the room's cookie, or null if absent/malformed. */
export function readGuestTokenHash(req: NextRequest, roomCode: string): string | null {
  const token = req.cookies.get(guestCookieName(roomCode))?.value;
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return null;
  return hashToken(token);
}

export function hashesEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a, "hex");
  const bb = Buffer.from(b, "hex");
  return ab.length === bb.length && ab.length > 0 && timingSafeEqual(ab, bb);
}
