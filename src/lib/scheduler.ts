import type { WebClient } from "@slack/web-api";

export interface Reminder {
  id: string;
  userId: string;
  fireAt: number; // epoch ms
  message: string;
}

// In-memory for Phase A; Phase B adds JSON persistence.
const reminders: Reminder[] = [];
let started = false;

export function scheduleReminder(userId: string, fireAt: number, message: string): Reminder {
  const r: Reminder = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    userId,
    fireAt,
    message,
  };
  reminders.push(r);
  console.log(`[scheduler] queued reminder for ${userId} at ${new Date(fireAt).toISOString()}: ${message}`);
  return r;
}

/** Poll for due reminders and DM them. Idempotent — safe to call once at boot. */
export function startScheduler(client: WebClient): void {
  if (started) return;
  started = true;
  setInterval(async () => {
    const now = Date.now();
    const due = reminders.filter((r) => r.fireAt <= now);
    for (const r of due) {
      const idx = reminders.indexOf(r);
      if (idx >= 0) reminders.splice(idx, 1);
      try {
        const im = await client.conversations.open({ users: r.userId });
        const channel = im.channel?.id;
        if (channel) {
          await client.chat.postMessage({
            channel,
            text: `⏰ Reminder: ${r.message}`,
          });
        }
        console.log(`[scheduler] fired reminder for ${r.userId}: ${r.message}`);
      } catch (e) {
        console.error(`[scheduler] delivery failed: ${(e as Error).message}`);
      }
    }
  }, 15_000);
  console.log("[scheduler] started (15s tick).");
}
