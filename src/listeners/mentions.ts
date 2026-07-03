import type { App } from "@slack/bolt";
import { queue } from "../lib/queue.js";
import { runSimplify } from "../pipelines/simplify.js";

/**
 * @Sahaay mentions. If the mention says "simplify", simplify the thread it was
 * posted in. Otherwise reply with a short help message.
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

    await client.chat.postMessage({
      channel,
      thread_ts: rootTs,
      text:
        "Hi, I'm Sahaay. I make Slack accessible.\n" +
        "• I auto-describe images and transcribe audio/video clips.\n" +
        "• Mention me with *simplify* on any thread for a plain-language digest.\n" +
        "• DM me in the assistant pane to ask what you missed in a channel.",
    });
  });
}
