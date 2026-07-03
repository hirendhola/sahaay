import type { App } from "@slack/bolt";
import { queue } from "../lib/queue.js";
import { runAltText } from "../pipelines/altText.js";
import { runTranscribe } from "../pipelines/transcribe.js";
import type { SlackFile } from "../pipelines/types.js";

// Dedup processed files (file_shared + message file_share overlap, and
// file_shared can fire multiple times). FIFO eviction at 500.
const processed = new Set<string>();
function markProcessed(id: string): boolean {
  if (processed.has(id)) return false;
  processed.add(id);
  if (processed.size > 500) {
    const first = processed.values().next().value;
    if (first) processed.delete(first);
  }
  return true;
}

const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/gif", "image/webp"]);
function isAudioVideo(mime: string): boolean {
  return (
    mime.startsWith("audio/") ||
    mime === "video/mp4" ||
    mime === "video/quicktime" ||
    mime === "video/webm"
  );
}

/**
 * Resolve the message timestamp to thread the reply under, from files.info
 * share metadata. Falls back to the provided default.
 */
function shareTs(file: any, channel: string, fallback: string): string {
  const shares = file?.shares ?? {};
  for (const scope of ["public", "private"]) {
    const arr = shares?.[scope]?.[channel];
    if (Array.isArray(arr) && arr[0]?.ts) return arr[0].ts;
  }
  return fallback;
}

function routeFile(app: App, file: SlackFile, channel: string, ts: string): void {
  if (IMAGE_TYPES.has(file.mimetype)) {
    queue.add(() => runAltText(app.client, file, channel, ts));
  } else if (isAudioVideo(file.mimetype)) {
    queue.add(() => runTranscribe(app.client, file, channel, ts));
  } else {
    console.log(`[fileShared] ignoring unsupported type ${file.mimetype}`);
  }
}

export function registerFileShared(app: App): void {
  app.event("file_shared", async ({ event, client }) => {
    const fileId = event.file_id;
    const channel = (event as any).channel_id;
    if (!fileId || !channel) return;
    if (!markProcessed(fileId)) return;

    try {
      const info = await client.files.info({ file: fileId });
      const file = info.file as any as SlackFile & { shares?: any };
      if (!file?.mimetype) return;
      const ts = shareTs(file, channel, (event as any).event_ts ?? String(Date.now() / 1000));
      routeFile(app, file, channel, ts);
    } catch (e) {
      console.error(`[fileShared] files.info failed: ${(e as Error).message}`);
    }
  });
}
