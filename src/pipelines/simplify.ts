import type { WebClient } from "@slack/web-api";
import { summarize } from "../lib/gemini.js";
import { react, removeReaction } from "../lib/reactions.js";
import { simplifyBlock, errorBlock } from "../blocks/replies.js";
import { bumpStats } from "../lib/store.js";

/**
 * Fetch a thread and post a plain-language digest in-thread.
 * `rootTs` is the parent message of the thread to simplify.
 */
export async function runSimplify(
  client: WebClient,
  channel: string,
  rootTs: string,
  botUserId: string
): Promise<void> {
  await react(client, channel, rootTs, "eyes");
  try {
    const replies = await client.conversations.replies({
      channel,
      ts: rootTs,
      limit: 100,
    });

    const lines = (replies.messages ?? [])
      .filter((m) => m.text && m.user !== botUserId && !m.bot_id)
      .map((m) => (m.text ?? "").replace(/<@([A-Z0-9]+)>/g, "@user"))
      .filter((t) => t.trim().length > 0);

    if (lines.length === 0) {
      await removeReaction(client, channel, rootTs, "eyes");
      await client.chat.postMessage({
        channel,
        thread_ts: rootTs,
        text: "There's nothing here for me to simplify yet.",
      });
      return;
    }

    const digest = await summarize(lines.join("\n\n"), "simplify");

    await client.chat.postMessage({
      channel,
      thread_ts: rootTs,
      text: `In plain language: ${digest}`,
      blocks: simplifyBlock(digest),
    });

    bumpStats(channel, { threadsSimplified: 1 });
    await removeReaction(client, channel, rootTs, "eyes");
    await react(client, channel, rootTs, "white_check_mark");
  } catch (e) {
    console.error(`[simplify] ${(e as Error).message}`);
    await removeReaction(client, channel, rootTs, "eyes");
    await react(client, channel, rootTs, "warning");
    await client.chat.postMessage({
      channel,
      thread_ts: rootTs,
      text: "Sorry — I couldn't simplify this thread this time.",
      blocks: errorBlock("simplify this thread"),
    });
  }
}
