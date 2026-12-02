// SERVER ONLY. Never import from client components.
import PocketBase from "pocketbase";

// Only the superuser *token string* is cached; every request gets its own PocketBase instance
// and authStore, so no auth state object is shared between concurrent requests.
let cachedToken: string | null = null;

function newClient(): PocketBase {
  const url = process.env.POCKETBASE_URL;
  if (!url) throw new Error("POCKETBASE_URL is not configured");
  const pb = new PocketBase(url);
  pb.autoCancellation(false);
  return pb;
}

export async function getServerPocketBase(): Promise<PocketBase> {
  const pb = newClient();
  if (cachedToken) {
    pb.authStore.save(cachedToken, null);
    if (pb.authStore.isValid) return pb;
  }
  const email = process.env.PB_SUPERUSER_EMAIL;
  const password = process.env.PB_SUPERUSER_PASSWORD;
  if (!email || !password) throw new Error("PocketBase superuser credentials are not configured");
  await pb.collection("_superusers").authWithPassword(email, password);
  cachedToken = pb.authStore.token;
  return pb;
}
