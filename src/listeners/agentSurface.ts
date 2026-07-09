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
  // Re-set prompts on every fresh open (Slack clears them once used), but
  // throttle to once per user per minute — the event can fire on tab switches.
  const lastPrompted = new Map<string, number>();

  app.event("app_home_opened", async ({ event, client }) => {
    const e = event as any;
    if (e.tab !== "messages" || !e.user) return;
    const last = lastPrompted.get(e.user) ?? 0;
    if (Date.now() - last < 60_000) return;
    lastPrompted.set(e.user, Date.now());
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
    console.log(`[agentSurface] app_context_changed: ${JSON.stringify(e).slice(0, 300)}`);
    const user: string | undefined = e.user ?? (body as any)?.authorizations?.[0]?.user_id;
    if (!user) return;
    const entities: any[] = e.context?.entities ?? [];
    const channel = entities.find(
      (ent) => typeof ent?.type === "string" && ent.type.endsWith("channel_id")
    )?.value;
    // Keep the last non-empty context: Slack sends {} when nothing relevant is
    // open, which would wipe the hint moments before the user's message lands.
    if (channel) {
      lastViewedChannel.set(user, channel);
      console.log(`[agentSurface] context hint for ${user}: channel ${channel}`);
    }
  });

  app.message(async ({ message, client, say }) => {
    const m = message as any;
    // Only fresh human text DMs — no bots, edits, joins, or file_share
    // (files are handled by the file_shared listener).
    if (m.channel_type !== "im" || m.subtype || m.bot_id || !m.user) return;
    const text = (m.text ?? "").trim();
    if (!text) return;

    // The agent DM is a flat conversation: reply at the root unless the user
    // is already inside a thread (threaded replies hide behind a "1 reply"
    // link the user never sees).
    const replyThread: string | undefined = m.thread_ts;
    const reply = (payload: { text: string; blocks?: any[] }) =>
      say(replyThread ? { ...payload, thread_ts: replyThread } : payload);
    const statusThread: string = m.thread_ts ?? m.ts;

    // Smoke test.
    if (text.toLowerCase() === "ping") {
      await reply({ text: "pong ✅" });
      return;
    }

    const setStatus = async (status: string) => {
      try {
        await (client.assistant.threads.setStatus as any)({
          channel_id: m.channel,
          thread_ts: statusThread,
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
      console.log(
        `[agentSurface] msg from ${m.user}: action_token=${actionToken ? "yes" : "NO"} ` +
          `context_channel=${lastViewedChannel.get(m.user) ?? "none"} keys=${Object.keys(m).join(",")}`
      );

      // Tell the model what the user is looking at so "this channel" resolves.
      // Prefer the app_context Slack embeds on the message itself (freshest),
      // then fall back to the last app_context_changed event.
      const msgEntities: any[] = m.app_context?.entities ?? [];
      const msgChannel = msgEntities.find(
        (ent: any) => typeof ent?.type === "string" && ent.type.endsWith("channel_id")
      )?.value;
      const hintChannel = msgChannel ?? lastViewedChannel.get(m.user);
      let agentInput = text;
      if (hintChannel) {
        let hintName = hintChannel;
        try {
          const info = await client.conversations.info({ channel: hintChannel });
          if (info.channel?.name) hintName = `#${info.channel.name}`;
        } catch {
          /* fall back to the raw ID */
        }
        agentInput = `${text}\n\n[Context: the user currently has ${hintName} open in Slack. If they say "this channel" or don't name one, they mean ${hintName}.]`;
      }

      const answer = await runAgent(agentInput, {
        client: client as any,
        userId: m.user,
        channelId: hintChannel,
        actionToken,
        // Root-level DM chat shares one conversation memory; threads get their own.
        threadKey: `${m.channel}:${m.thread_ts ?? "root"}`,
        setStatus,
      });

      await reply({ text: answer, blocks: narrationBlock(answer) });
      console.log(`[agentSurface] answered ${m.user} (${answer.length} chars)`);
    } catch (err) {
      console.error(`[agentSurface] ${(err as Error).message}`);
      await reply({ text: "Sorry — I ran into a problem with that. Please try again." });
    } finally {
      // Flat replies don't land in the status thread, so clear it explicitly.
      await setStatus("");
    }
  });
}
