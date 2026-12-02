"use client";
import PocketBase from "pocketbase";

let client: PocketBase | null = null;

/** Unauthenticated client used only to subscribe to a single public `sessions` record. */
export function getBrowserPocketBase(): PocketBase | null {
  const url = process.env.NEXT_PUBLIC_POCKETBASE_URL;
  if (!url) return null;
  client ??= new PocketBase(url);
  return client;
}
