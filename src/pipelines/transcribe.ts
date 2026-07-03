import type { WebClient } from "@slack/web-api";
import { transcribeAudio } from "../lib/gemini.js";
import { downloadSlackFile, toBase64, FileTooLargeError } from "../lib/slackFiles.js";
import { react, removeReaction } from "../lib/reactions.js";
import { transcriptBlock, errorBlock } from "../blocks/replies.js";
import { bumpStats } from "../lib/store.js";
import type { SlackFile } from "./types.js";

export async function runTranscribe(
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
    const { transcript, summary } = await transcribeAudio(toBase64(buf), file.mimetype);

    await client.chat.postMessage({
      channel,
      thread_ts: ts,
      text: `Transcript: ${transcript}`,
      blocks: transcriptBlock(transcript, summary),
    });

    // Listening time returned: use the clip's real duration if Slack provides it,
    // otherwise estimate from the transcript (~2.5 spoken words/second).
    const durationMs = (file as any).duration_ms as number | undefined;
    const words = transcript.split(/\s+/).filter(Boolean).length;
    const seconds = durationMs ? Math.round(durationMs / 1000) : Math.round(words / 2.5);
    bumpStats(channel, { clipsTranscribed: 1, listeningSeconds: seconds });

    await removeReaction(client, channel, ts, "eyes");
    await react(client, channel, ts, "white_check_mark");
  } catch (e) {
    console.error(`[transcribe] ${(e as Error).message}`);
    await removeReaction(client, channel, ts, "eyes");
    await react(client, channel, ts, "warning");
    const tooBig = e instanceof FileTooLargeError;
    await client.chat.postMessage({
      channel,
      thread_ts: ts,
      text: tooBig
        ? "This clip is too large for me to transcribe (over 20MB)."
        : "Sorry — I couldn't transcribe this clip this time.",
      blocks: tooBig
        ? [
            {
              type: "section",
              text: {
                type: "mrkdwn",
                text: "This clip is too large for me to transcribe (over 20MB).",
              },
            },
          ]
        : errorBlock("transcribe this clip"),
    });
  }
}
