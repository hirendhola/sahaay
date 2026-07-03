import type { WebClient } from "@slack/web-api";
import type { NarrateMessage } from "./gemini.js";

// Cache user id -> display name for the process lifetime.
const userNameCache = new Map<string, string>();
// Cache channel name (lowercased) -> id.
const channelIdCache = new Map<string, string>();

async function resolveUserName(client: WebClient, userId: string): Promise<string> {
  if (userNameCache.has(userId)) return userNameCache.get(userId)!;
  try {
    const res = await client.users.info({ user: userId });
    const p = res.user?.profile;
    const name =
      p?.display_name?.trim() ||
      p?.real_name?.trim() ||
      (res.user as any)?.name ||
      userId;
    userNameCache.set(userId, name);
    return name;
  } catch {
    userNameCache.set(userId, userId);
    return userId;
  }
}

/**
 * Slack renders "#channel" as a link that arrives in message text as
 * <#C0123ABCD|channel-name> (or <#C0123ABCD>). Extract the channel ID directly
 * when present — most reliable path.
 */
function parseChannelMention(query: string): { id?: string; name?: string } {
  const m = query.match(/<#(C[A-Z0-9]+)(?:\|([^>]+))?>/);
  if (m) return { id: m[1], name: m[2]?.toLowerCase() };
  return {};
}

/** Pull a plain "#channel" or "in channel" name out of a question, if present. */
function parseChannelName(query: string): string | undefined {
  const hash = query.match(/#([a-z0-9][a-z0-9._-]*)/i);
  if (hash) return hash[1].toLowerCase();
  const named = query.match(/\bin\s+#?([a-z0-9][a-z0-9._-]{1,80})/i);
  if (named) return named[1].toLowerCase().replace(/[.,!?]+$/, "");
  return undefined;
}

async function resolveChannelId(
  client: WebClient,
  name: string
): Promise<string | undefined> {
  const key = name.toLowerCase();
  if (channelIdCache.has(key)) return channelIdCache.get(key);

  let cursor: string | undefined;
  do {
    const res = await client.conversations.list({
      types: "public_channel,private_channel",
      limit: 200,
      exclude_archived: true,
      cursor,
    });
    for (const c of res.channels ?? []) {
      if (c.name && c.id) {
        channelIdCache.set(c.name.toLowerCase(), c.id);
      }
    }
    if (channelIdCache.has(key)) return channelIdCache.get(key);
    cursor = res.response_metadata?.next_cursor || undefined;
  } while (cursor);

  return undefined;
}

export interface SearchResult {
  channelName?: string;
  messages: NarrateMessage[];
  usedRts: boolean;
}

/**
 * Gather recent Slack messages relevant to a narration question.
 *
 * Primary path: conversations.history on a resolved channel (last 24h, up to 100).
 * If `channelId` is provided (e.g. from Assistant thread context), it is used
 * directly. Otherwise we parse "#channel" out of the query.
 */
export async function searchSlack(
  client: WebClient,
  query: string,
  channelId?: string
): Promise<SearchResult> {
  let name: string | undefined;
  let id: string | undefined;

  // 1) Explicit "#channel" link in the question wins (gives us the ID directly).
  const mention = parseChannelMention(query);
  if (mention.id) {
    id = mention.id;
    name = mention.name;
  }

  // 2) Plain "#name" / "in name" text.
  if (!id) {
    name = parseChannelName(query);
    if (name) id = await resolveChannelId(client, name);
  }

  // 3) Fall back to the channel the user is currently viewing (assistant context).
  if (!id && channelId) {
    id = channelId;
  }

  if (!id) {
    return { channelName: name, messages: [], usedRts: false };
  }

  // Resolve the channel's real name for the header if we don't have it.
  if (!name) {
    try {
      const info = await client.conversations.info({ channel: id });
      name = info.channel?.name;
    } catch {
      /* ignore */
    }
  }

  const oldest = String(Math.floor(Date.now() / 1000) - 24 * 60 * 60);
  let history;
  try {
    history = await client.conversations.history({
      channel: id,
      oldest,
      limit: 100,
      inclusive: true,
    });
  } catch (e) {
    console.warn(`[slackSearch] history failed: ${(e as Error).message}`);
    return { channelName: name, messages: [], usedRts: false };
  }

  const raw = (history.messages ?? [])
    .filter((m) => m.type === "message" && !m.subtype && m.text)
    .reverse(); // chronological order

  const messages: NarrateMessage[] = [];
  for (const m of raw) {
    const userId = (m as any).user as string | undefined;
    const userName = userId ? await resolveUserName(client, userId) : "someone";
    messages.push({
      user: userName,
      text: (m.text ?? "").replace(/<@([A-Z0-9]+)>/g, "@user"),
      time: m.ts
        ? new Date(Number(m.ts) * 1000).toLocaleTimeString("en-US", {
            hour: "2-digit",
            minute: "2-digit",
          })
        : undefined,
    });
  }

  return { channelName: name, messages, usedRts: false };
}
