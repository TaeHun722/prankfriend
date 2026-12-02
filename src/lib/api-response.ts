import { NextResponse, type NextRequest } from "next/server";
import { ClientResponseError } from "pocketbase";
import { ZodError } from "zod";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json(data, { ...init, headers: { "Cache-Control": "no-store", ...init?.headers } });
}

function errorResponse(e: unknown) {
  if (e instanceof ApiError) return ok({ error: { code: e.code, message: e.message } }, { status: e.status });
  if (e instanceof ZodError) {
    return ok({ error: { code: "INVALID_INPUT", message: e.issues[0]?.message ?? "잘못된 요청입니다." } }, { status: 400 });
  }
  // Never leak PocketBase/internal details to the client.
  console.error("[api] unexpected error", e instanceof ClientResponseError ? { status: e.status, url: e.url, data: e.response } : e);
  return ok({ error: { code: "SERVER_ERROR", message: "서버 오류가 발생했습니다. 잠시 후 다시 시도하세요." } }, { status: 500 });
}

export function handler(fn: (req: NextRequest) => Promise<Response>) {
  return async (req: NextRequest) => {
    try {
      return await fn(req);
    } catch (e) {
      return errorResponse(e);
    }
  };
}

export async function readJson(req: NextRequest): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new ApiError(400, "INVALID_JSON", "잘못된 요청 형식입니다.");
  }
}

export function isUniqueConflict(e: unknown, field?: string): boolean {
  if (!(e instanceof ClientResponseError) || e.status !== 400) return false;
  const data = (e.response?.data ?? {}) as Record<string, { code?: string }>;
  const keys = Object.keys(data).filter((k) => data[k]?.code === "validation_not_unique");
  return field ? keys.includes(field) : keys.length > 0;
}

export function isNotFound(e: unknown): boolean {
  return e instanceof ClientResponseError && e.status === 404;
}
