import { z } from "zod";
import { ACTION_TYPES } from "@/features/game-engine/types";

export const roomCodeSchema = z.string().regex(/^\d{4}$/, "방 코드는 4자리 숫자입니다.");
export const recordIdSchema = z.string().regex(/^[a-z0-9]{15}$/, "잘못된 ID입니다.");

export const nicknameSchema = z
  .string()
  .transform((s) => s.normalize("NFC").replace(/\s+/g, " ").trim())
  .pipe(
    z
      .string()
      .min(1, "닉네임을 입력하세요.")
      .max(12, "닉네임은 12자 이하로 입력하세요.")
      .regex(/^[^\p{C}<>]+$/u, "닉네임에 사용할 수 없는 문자가 있습니다."),
  );

export const nicknameKey = (nickname: string) => nickname.toLowerCase().replace(/\s/g, "");

export const createBodySchema = z.object({ nickname: nicknameSchema });
export const joinBodySchema = z.object({ roomCode: roomCodeSchema, nickname: nicknameSchema });
export const readyBodySchema = z.object({ roomCode: roomCodeSchema, ready: z.boolean() });
export const startBodySchema = z.object({ roomCode: roomCodeSchema });
export const sessionBodySchema = z.object({ sessionId: recordIdSchema });
export const actionBodySchema = z.object({
  sessionId: recordIdSchema,
  actionType: z.enum(ACTION_TYPES),
  targetPlayerId: recordIdSchema.nullish().transform((v) => v ?? null),
});
