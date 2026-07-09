import type { App } from "@slack/bolt";
import { runAgent } from "../agent/loop.js";
import { narrationBlock } from "../blocks/replies.js";

/**
 * Slack's Agent messaging experience (manifest feature `agent_view`).
 *
 * Replaces Bolt's Assistant class (assistant_view):
 * - `app_home_opened` (tab === "messages") replaces assistant_thread_started —
 *   we set the suggested prompts that now live at the top of the Messages tab.
 * - `app_context_changed` replaces assistant_thread_context_changed — Slack
 *   pushes what the user is currently viewing; we keep the latest channel per
 *   user as the channel hint for the agent loop.
 * - Plain `message.im` events replace the Assistant userMessage handler.
 *
 * assistant.threads.setStatus / setSuggestedPrompts are unchanged APIs
 * (thread_ts is now optional for prompts). Enabled via SAHAAY_SURFACE=agent.
 */

const SUGGESTED_PROMPTS = [
  {
    title: "Catch me up on everything",
    message: "Catch me up on everything.",
  },
  {
    title: "Summarize pricing, simply",
    message: "What did the team decide about pricing? Explain it simply.",
  },
  {
    title: "Remind me before the meeting",
    message: "Find the next meeting mentioned in #sahaay-test and remind me 30 minutes before it.",
  },
];

// Latest viewed channel per user, from app_context_changed (entities ordered
// by relevance; empty context means nothing relevant is open).
const lastViewedChannel = new Map<string, string>();

export function registerAgentSurface(app: App): void {
  // Refresh prompts at most once per user per process boot.
  const prompted = new Set<string>();

  app.event("app_home_opened", async ({ event, client }) => {
    const e = event as any;
    if (e.tab !== "messages" || !e.user) return;
    if (prompted.has(e.user)) return;
    prompted.add(e.user);
    try {
      await (client.assistant.threads.setSuggestedPrompts as any)({
        channel_id: e.channel,
        title: "Try asking:",
        prompts: SUGGESTED_PROMPTS,
      });
      console.log(`[agentSurface] suggested prompts set for ${e.user}`);
    } catch (err) {
      console.error(`[agentSurface] setSuggestedPrompts failed: ${(err as Error).message}`);
    }
  });

  app.event("app_context_changed" as any, async ({ event, body }) => {
    const e = event as any;
    const user: string | undefined = e.user ?? (body as any)?.authorizations?.[0]?.user_id;
    if (!user) return;
    const entities: any[] = e.context?.entities ?? [];
    const channel = entities.find(
      (ent) => typeof ent?.type === "string" && ent.type.endsWith("channel_id")
    )?.value;
    if (channel) lastViewedChannel.set(user, channel);
    else lastViewedChannel.delete(user);
  });

  app.message(async ({ message, client, say }) => {
    const m = message as any;
    // Only fresh human text DMs — no bots, edits, joins, or file_share
    // (files are handled by the file_shared listener).
    if (m.channel_type !== "im" || m.subtype || m.bot_id || !m.user) return;
    const text = (m.text ?? "").trim();
    if (!text) return;

    const threadTs: string = m.thread_ts ?? m.ts;
    const reply = (payload: { text: string; blocks?: any[] }) =>
      say({ ...payload, thread_ts: threadTs });

    // Smoke test.
    if (text.toLowerCase() === "ping") {
      await reply({ text: "pong ✅" });
      return;
    }

    const setStatus = async (status: string) => {
      try {
        await (client.assistant.threads.setStatus as any)({
          channel_id: m.channel,
          thread_ts: threadTs,
          status,
        });
      } catch (err) {
        // Non-fatal: status is cosmetic.
        console.warn(`[agentSurface] setStatus failed: ${(err as Error).message}`);
      }
    };

    await setStatus("is thinking…");
    try {
      // action_token enables Real-Time Search (assistant.search.context);
      // delivered on live message events when available.
      const actionToken: string | undefined =
        m.action_token ?? m.assistant_thread?.action_token;

      const answer = await runAgent(text, {
        client: client as any,
        userId: m.user,
        channelId: lastViewedChannel.get(m.user),
        actionToken,
        threadKey: `${m.channel}:${threadTs}`,
        setStatus,
      });

      await reply({ text: answer, blocks: narrationBlock(answer) });
    } catch (err) {
      console.error(`[agentSurface] ${(err as Error).message}`);
      await reply({ text: "Sorry — I ran into a problem with that. Please try again." });
      await setStatus("");
    }
  });
}
