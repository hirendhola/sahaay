import type { App } from "@slack/bolt";
import { queue } from "../lib/queue.js";
import { runSimplify } from "../pipelines/simplify.js";
import { getStats } from "../lib/store.js";
import { reportBlock } from "../blocks/replies.js";

/**
 * @Sahaay mentions:
 * - "simplify" → simplify the thread it was posted in
 * - "report"   → post an accessibility scorecard for the channel
 * - otherwise  → a short help message
 */
export function registerMentions(app: App, botUserId: () => string): void {
  app.event("app_mention", async ({ event, client }) => {
    const text = (event.text ?? "").toLowerCase();
    const channel = event.channel;
    // Thread root: if mentioned inside a thread, use that root; else the message itself.
    const rootTs = (event as any).thread_ts ?? event.ts;

    if (text.includes("simplify")) {
      queue.add(() => runSimplify(client as any, channel, rootTs, botUserId()));
      return;
    }

    if (text.includes("report")) {
      try {
        const info = await client.conversations.info({ channel });
        const name = info.channel?.name ?? "this channel";
        const stats = getStats(channel);
        await client.chat.postMessage({
          channel,
          thread_ts: rootTs,
          text: "Accessibility report",
          blocks: reportBlock(name, stats),
        });
      } catch (e) {
        console.error(`[mentions] report failed: ${(e as Error).message}`);
      }
      return;
    }

    await client.chat.postMessage({
      channel,
      thread_ts: rootTs,
      text:
        "Hi, I'm Sahaay. I make Slack accessible.\n" +
        "• I auto-describe images and transcribe audio/video clips.\n" +
        "• Mention me with *simplify* on any thread for a plain-language digest.\n" +
        "• Mention me with *report* for this channel's accessibility scorecard.\n" +
        "• DM me in the assistant pane to ask what you missed in a channel.",
    });
  });
}
