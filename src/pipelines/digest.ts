import type { WebClient } from "@slack/web-api";
import { gatherFromAllChannels } from "../lib/slackSearch.js";
import { digest } from "../lib/gemini.js";
import { digestBlock } from "../blocks/replies.js";

/** Build the catch-up text across all channels Sahaay can see. */
export async function buildDigest(client: WebClient): Promise<string> {
  const { messages, stats } = await gatherFromAllChannels(client);
  return digest(messages, stats);
}

/**
 * Build a proactive catch-up and DM it to a user. Used by the scheduled morning
 * job (and available for on-demand delivery to a DM).
 */
export async function runDigest(client: WebClient, userId: string): Promise<void> {
  const body = await buildDigest(client);

  // Open (or reuse) a DM with the user, then post there.
  const im = await client.conversations.open({ users: userId });
  const channel = im.channel?.id;
  if (!channel) throw new Error("could not open DM channel");

  await client.chat.postMessage({
    channel,
    text: "Your Sahaay catch-up",
    blocks: digestBlock(body),
  });
}
