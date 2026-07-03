import { Assistant } from "@slack/bolt";
import { runNarrate } from "../pipelines/narrate.js";
import { narrationBlock } from "../blocks/replies.js";

const HELP =
  "I'm Sahaay, your accessibility assistant. I can:\n" +
  "• Tell you what you missed in a channel — ask \"What did I miss in #channel today?\"\n" +
  "• Simplify long threads — mention me with *simplify* on any thread.\n" +
  "• I also auto-describe images and transcribe audio/video clips posted in channels.";

export const assistant = new Assistant({
  threadStarted: async ({ event, say, setSuggestedPrompts, saveThreadContext }) => {
    await say(
      "Hi! I'm Sahaay. I can narrate what you missed in a channel or simplify long threads. What would you like?"
    );

    const context = event.assistant_thread.context;
    const channelHint = context?.channel_id ? "this channel" : "#sahaay-test";

    await setSuggestedPrompts({
      title: "Try asking:",
      prompts: [
        {
          title: `What did I miss in ${channelHint} today?`,
          message: `What did I miss in ${channelHint} today?`,
        },
        {
          title: "Summarize the latest discussion",
          message: "Summarize the latest discussion in this channel.",
        },
        {
          title: "How do you help?",
          message: "How do you help?",
        },
      ],
    });

    await saveThreadContext();
  },

  threadContextChanged: async ({ saveThreadContext }) => {
    await saveThreadContext();
  },

  userMessage: async ({ message, client, say, setStatus, getThreadContext }) => {
    const text = ((message as any).text ?? "").trim();

    // Phase-1 smoke test.
    if (text.toLowerCase() === "ping") {
      await say("pong ✅");
      return;
    }

    if (/how do you help|what can you do|help/i.test(text) && text.length < 40) {
      await say(HELP);
      return;
    }

    await setStatus("is thinking…");
    try {
      const ctx = await getThreadContext();
      const channelId = ctx?.channel_id;
      const { text: narrative, usedRts } = await runNarrate(client as any, text, channelId);
      await say({ text: narrative, blocks: narrationBlock(narrative) });
      if (usedRts) console.log("[assistant] narration used RTS context");
    } catch (e) {
      console.error(`[assistant] ${(e as Error).message}`);
      await say(
        "Sorry — I ran into a problem answering that. Please try again, and name the channel like \"#channel-name\"."
      );
    }
  },
});
