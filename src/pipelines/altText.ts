import type { WebClient } from "@slack/web-api";
import { describeImage } from "../lib/gemini.js";
import { downloadSlackFile, toBase64, FileTooLargeError } from "../lib/slackFiles.js";
import { react, removeReaction } from "../lib/reactions.js";
import { altTextBlock, errorBlock } from "../blocks/replies.js";
import { bumpStats } from "../lib/store.js";
import type { SlackFile } from "./types.js";

export async function runAltText(
  client: WebClient,
  file: SlackFile,
  channel: string,
  ts: string
): Promise<void> {
  await react(client, channel, ts, "eyes");
  try {
    const url = file.url_private_download ?? file.url_private;
    if (!url) throw new Error("file has no download URL");

    const buf = await downloadSlackFile(url);
    const description = await describeImage(toBase64(buf), file.mimetype);

    await client.chat.postMessage({
      channel,
      thread_ts: ts,
      text: `Image description: ${description}`,
      blocks: altTextBlock(description),
    });

    bumpStats(channel, { imagesDescribed: 1 });
    await removeReaction(client, channel, ts, "eyes");
    await react(client, channel, ts, "white_check_mark");
  } catch (e) {
    await handleFailure(client, channel, ts, e, "describe this image");
  }
}

async function handleFailure(
  client: WebClient,
  channel: string,
  ts: string,
  e: unknown,
  action: string
): Promise<void> {
  console.error(`[altText] ${(e as Error).message}`);
  await removeReaction(client, channel, ts, "eyes");
  await react(client, channel, ts, "warning");
  const tooBig = e instanceof FileTooLargeError;
  await client.chat.postMessage({
    channel,
    thread_ts: ts,
    text: tooBig
      ? "This image is too large for me to process (over 20MB)."
      : `Sorry — I couldn't ${action} this time.`,
    blocks: tooBig
      ? [
          {
            type: "section",
            text: {
              type: "mrkdwn",
              text: "This image is too large for me to process (over 20MB).",
            },
          },
        ]
      : errorBlock(action),
  });
}
