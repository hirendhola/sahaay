import { Type } from "@google/genai";
import type { FunctionDeclaration } from "@google/genai";
import type { WebClient } from "@slack/web-api";

import { searchSlack } from "../lib/slackSearch.js";
import { buildDigest } from "../pipelines/digest.js";
import { summarize, describeImage, transcribeAudio } from "../lib/gemini.js";
import { downloadSlackFile, toBase64 } from "../lib/slackFiles.js";
import { scheduleReminder } from "../lib/scheduler.js";
import { rememberPreference, getPreferences } from "../lib/memory.js";

export interface ToolContext {
  client: WebClient;
  userId: string;
  channelId?: string;
  actionToken?: string;
}

export interface Tool {
  declaration: FunctionDeclaration;
  statusVerb: string; // shown live as "is <verb>…"
  execute: (args: Record<string, any>, ctx: ToolContext) => Promise<Record<string, unknown>>;
}

const trimMsgs = (
  msgs: { user: string; text: string; time?: string }[],
  cap = 40
) =>
  msgs.slice(-cap).map((m) => ({
    user: m.user,
    text: m.text.length > 500 ? m.text.slice(0, 500) + "…" : m.text,
    time: m.time,
  }));

export const tools: Tool[] = [
  {
    statusVerb: "searching messages",
    declaration: {
      name: "search_messages",
      description:
        "Search Slack for messages relevant to a question. Uses semantic Real-Time Search when available, otherwise recent history. Optionally scope to a channel by name.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          query: { type: Type.STRING, description: "What to search for." },
          channel: {
            type: Type.STRING,
            description: "Optional channel name (without #) to scope the search.",
          },
        },
        required: ["query"],
      },
    },
    execute: async (args, ctx) => {
      const q = args.channel ? `${args.query} #${args.channel}` : args.query;
      const res = await searchSlack(ctx.client, String(q), ctx.channelId, ctx.actionToken);
      return {
        channel: res.channelName,
        used_realtime_search: res.usedRts,
        count: res.messages.length,
        messages: trimMsgs(res.messages),
      };
    },
  },

  {
    statusVerb: "reading the channel",
    declaration: {
      name: "read_channel",
      description:
        "Read the recent messages (last ~24 hours) from a channel by name, including shared images and clips that Sahaay has described.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          channel_name: { type: Type.STRING, description: "Channel name without the # sign." },
        },
        required: ["channel_name"],
      },
    },
    execute: async (args, ctx) => {
      const res = await searchSlack(ctx.client, `#${args.channel_name}`, undefined, undefined);
      return {
        channel: res.channelName ?? args.channel_name,
        count: res.messages.length,
        messages: trimMsgs(res.messages, 60),
      };
    },
  },

  {
    statusVerb: "reading the thread",
    declaration: {
      name: "read_thread",
      description: "Read all replies in a specific thread, given its channel ID and the parent message timestamp.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          channel_id: { type: Type.STRING },
          thread_ts: { type: Type.STRING, description: "Timestamp (ts) of the thread's parent message." },
        },
        required: ["channel_id", "thread_ts"],
      },
    },
    execute: async (args, ctx) => {
      const r = await ctx.client.conversations.replies({
        channel: String(args.channel_id),
        ts: String(args.thread_ts),
        limit: 100,
      });
      const messages = (r.messages ?? [])
        .filter((m) => m.text)
        .map((m) => ({ user: (m as any).user ?? "someone", text: (m.text ?? "").slice(0, 500) }));
      return { count: messages.length, messages };
    },
  },

  {
    statusVerb: "looking at your channels",
    declaration: {
      name: "list_my_channels",
      description: "List the channels Sahaay is a member of and can read.",
      parameters: { type: Type.OBJECT, properties: {} },
    },
    execute: async (_args, ctx) => {
      const names: string[] = [];
      let cursor: string | undefined;
      do {
        const res = await ctx.client.conversations.list({
          types: "public_channel,private_channel",
          limit: 200,
          exclude_archived: true,
          cursor,
        });
        for (const c of res.channels ?? []) {
          if (c.is_member && c.name) names.push(c.name);
        }
        cursor = res.response_metadata?.next_cursor || undefined;
      } while (cursor);
      return { channels: names };
    },
  },

  {
    statusVerb: "putting together your catch-up",
    declaration: {
      name: "catch_me_up",
      description:
        "Build a full catch-up digest across all channels Sahaay can see, including what shared images and voice notes contained. Use for 'what did I miss everywhere' style requests.",
      parameters: { type: Type.OBJECT, properties: {} },
    },
    execute: async (_args, ctx) => {
      const digest = await buildDigest(ctx.client, ctx.userId);
      return { digest };
    },
  },

  {
    statusVerb: "describing the file",
    declaration: {
      name: "describe_file",
      description:
        "Describe an image, or transcribe an audio/video clip, given its Slack file ID. Use to make an older or specific file accessible on demand.",
      parameters: {
        type: Type.OBJECT,
        properties: { file_id: { type: Type.STRING } },
        required: ["file_id"],
      },
    },
    execute: async (args, ctx) => {
      const info = await ctx.client.files.info({ file: String(args.file_id) });
      const file = info.file as any;
      if (!file?.mimetype) return { error: "file not found or has no type" };
      const url = file.url_private_download ?? file.url_private;
      if (!url) return { error: "file has no download URL" };
      const buf = await downloadSlackFile(url);
      const b64 = toBase64(buf);
      if (String(file.mimetype).startsWith("image/")) {
        const description = await describeImage(b64, file.mimetype);
        return { type: "image", description };
      }
      const { transcript, summary } = await transcribeAudio(b64, file.mimetype);
      return { type: "audio/video", transcript, summary };
    },
  },

  {
    statusVerb: "simplifying",
    declaration: {
      name: "simplify_text",
      description: "Rewrite text into a short, plain-language digest for accessibility (cognitive load, non-native speakers).",
      parameters: {
        type: Type.OBJECT,
        properties: { text: { type: Type.STRING } },
        required: ["text"],
      },
    },
    execute: async (args) => {
      const plain = await summarize(String(args.text), "simplify");
      return { plain };
    },
  },

  {
    statusVerb: "scheduling your reminder",
    declaration: {
      name: "schedule_reminder",
      description:
        "Schedule a reminder to be DMed to the user at a future time. Provide EITHER minutes_from_now OR at_iso (ISO-8601). Use the current time given in the system prompt to compute this.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          message: { type: Type.STRING, description: "What to remind the user about." },
          minutes_from_now: { type: Type.NUMBER, description: "Minutes from now to fire." },
          at_iso: { type: Type.STRING, description: "Absolute ISO-8601 time to fire." },
        },
        required: ["message"],
      },
    },
    execute: async (args, ctx) => {
      let fireAt: number;
      if (args.at_iso) {
        const t = Date.parse(String(args.at_iso));
        if (Number.isNaN(t)) return { error: "could not parse at_iso" };
        fireAt = t;
      } else if (typeof args.minutes_from_now === "number") {
        fireAt = Date.now() + args.minutes_from_now * 60_000;
      } else {
        return { error: "provide minutes_from_now or at_iso" };
      }
      if (fireAt <= Date.now()) return { error: "that time is in the past" };
      scheduleReminder(ctx.userId, fireAt, String(args.message));
      return { ok: true, scheduled_for: new Date(fireAt).toISOString() };
    },
  },

  {
    statusVerb: "remembering that",
    declaration: {
      name: "remember_preference",
      description:
        "Remember a user preference. Supported keys: name, language, verbosity (brief|detailed), format (bullets|narrative), digest_hour (0-23).",
      parameters: {
        type: Type.OBJECT,
        properties: {
          key: { type: Type.STRING },
          value: { type: Type.STRING },
        },
        required: ["key", "value"],
      },
    },
    execute: async (args, ctx) => {
      const prefs = rememberPreference(ctx.userId, String(args.key), String(args.value));
      return { ok: true, preferences: prefs };
    },
  },

  {
    statusVerb: "checking your preferences",
    declaration: {
      name: "get_preferences",
      description: "Get the user's stored preferences.",
      parameters: { type: Type.OBJECT, properties: {} },
    },
    execute: async (_args, ctx) => {
      return { preferences: getPreferences(ctx.userId) };
    },
  },

  {
    statusVerb: "sending you a direct message",
    declaration: {
      name: "send_dm_to_me",
      description: "Send a direct message to the user (useful to deliver a result they can keep outside this pane).",
      parameters: {
        type: Type.OBJECT,
        properties: { text: { type: Type.STRING } },
        required: ["text"],
      },
    },
    execute: async (args, ctx) => {
      const im = await ctx.client.conversations.open({ users: ctx.userId });
      const channel = im.channel?.id;
      if (!channel) return { error: "could not open DM" };
      await ctx.client.chat.postMessage({ channel, text: String(args.text) });
      return { sent: true };
    },
  },
];
