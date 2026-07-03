import type { WebClient } from "@slack/web-api";
import { searchSlack } from "../lib/slackSearch.js";
import { narrate } from "../lib/gemini.js";

export interface NarrateResult {
  text: string;
  usedRts: boolean;
}

/**
 * Answer a "what did I miss" style question grounded in real Slack messages.
 * `channelId` may come from the Assistant thread context (the channel the user
 * is currently viewing) and is used when the question doesn't name one.
 */
export async function runNarrate(
  client: WebClient,
  question: string,
  channelId?: string,
  actionToken?: string
): Promise<NarrateResult> {
  const { channelName, messages, usedRts } = await searchSlack(
    client,
    question,
    channelId,
    actionToken
  );

  if (messages.length === 0) {
    const where = channelName
      ? `in #${channelName}`
      : "in the channels I can see";
    return {
      text:
        `I couldn't find recent messages ${where}. ` +
        "Make sure I've been invited to the channels you care about — then ask again, " +
        "or name a specific channel like \"#channel-name\".",
      usedRts,
    };
  }

  const text = await narrate(messages, question, channelName);
  return { text, usedRts };
}
