import type { WebClient } from "@slack/web-api";

/** Best-effort reaction; never throws (already-reacted etc. is fine). */
export async function react(
  client: WebClient,
  channel: string,
  ts: string,
  name: string
): Promise<void> {
  try {
    await client.reactions.add({ channel, timestamp: ts, name });
  } catch (e) {
    const msg = (e as any)?.data?.error ?? (e as Error).message;
    if (msg !== "already_reacted") {
      console.warn(`[reactions] add ${name} failed: ${msg}`);
    }
  }
}

export async function removeReaction(
  client: WebClient,
  channel: string,
  ts: string,
  name: string
): Promise<void> {
  try {
    await client.reactions.remove({ channel, timestamp: ts, name });
  } catch {
    /* ignore */
  }
}
