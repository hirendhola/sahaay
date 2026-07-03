import { Assistant } from "@slack/bolt";
import { runNarrate } from "../pipelines/narrate.js";
import { buildDigest } from "../pipelines/digest.js";
import { narrationBlock, digestBlock } from "../blocks/replies.js";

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
          title: "Catch me up on everything",
          message: "Catch me up on everything.",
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

    // Proactive catch-up on demand.
    if (/\b(catch me up|catch up|daily digest|digest|what did i miss everywhere|catch up on everything)\b/i.test(text)) {
      await setStatus("is putting together your catch-up…");
      try {
        const body = await buildDigest(client as any);
        await say({ text: "Your Sahaay catch-up", blocks: digestBlock(body) });
      } catch (e) {
        console.error(`[assistant] digest failed: ${(e as Error).message}`);
        await say("Sorry — I couldn't build your catch-up just now. Please try again.");
      }
      return;
    }

    await setStatus("is thinking…");
    try {
      const ctx = await getThreadContext();
      const channelId = ctx?.channel_id;

      // action_token is required for RTS (assistant.search.context) bot calls.
      // It's delivered in the assistant message event; extract defensively.
      const m = message as any;
      const actionToken: string | undefined =
        m.action_token ?? m.assistant_thread?.action_token ?? m.event?.action_token;
      if (!actionToken) {
        console.log(
          "[assistant] no action_token found. message keys:",
          Object.keys(m).join(", ")
        );
      }

      const { text: narrative, usedRts } = await runNarrate(
        client as any,
        text,
        channelId,
        actionToken
      );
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
