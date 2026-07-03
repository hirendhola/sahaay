import { Assistant } from "@slack/bolt";
import { runAgent } from "../agent/loop.js";
import { narrationBlock } from "../blocks/replies.js";

export const assistant = new Assistant({
  threadStarted: async ({ event, say, setSuggestedPrompts, saveThreadContext }) => {
    await say(
      "Hi! I'm Sahaay. I can search your channels, describe images and clips, summarize threads, catch you up, and even schedule reminders — just ask in plain language."
    );

    const context = event.assistant_thread.context;
    const channelHint = context?.channel_id ? "this channel" : "#sahaay-test";

    await setSuggestedPrompts({
      title: "Try asking:",
      prompts: [
        {
          title: "Catch me up on everything",
          message: "Catch me up on everything.",
        },
        {
          title: "Summarize pricing, simply",
          message: `What did the team decide about pricing in ${channelHint}? Explain it simply.`,
        },
        {
          title: "Remind me before the meeting",
          message: `Find the next meeting mentioned in ${channelHint} and remind me 30 minutes before it.`,
        },
      ],
    });

    await saveThreadContext();
  },

  threadContextChanged: async ({ saveThreadContext }) => {
    await saveThreadContext();
  },

  userMessage: async ({ message, client, say, setStatus, getThreadContext }) => {
    const m = message as any;
    const text = (m.text ?? "").trim();

    // Smoke test.
    if (text.toLowerCase() === "ping") {
      await say("pong ✅");
      return;
    }

    await setStatus("is thinking…");
    try {
      const ctx = await getThreadContext();
      const channelId = ctx?.channel_id;

      // action_token enables Real-Time Search (assistant.search.context) for the
      // search tool; delivered in the assistant message event.
      const actionToken: string | undefined =
        m.action_token ?? m.assistant_thread?.action_token ?? m.event?.action_token;

      const threadKey = `${m.channel ?? "dm"}:${m.thread_ts ?? m.ts ?? "root"}`;

      const answer = await runAgent(text, {
        client: client as any,
        userId: m.user,
        channelId,
        actionToken,
        threadKey,
        setStatus,
      });

      await say({ text: answer, blocks: narrationBlock(answer) });
    } catch (e) {
      console.error(`[assistant] ${(e as Error).message}`);
      await say("Sorry — I ran into a problem with that. Please try again.");
    }
  },
});
