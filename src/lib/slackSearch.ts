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

const cleanText = (t: string) => t.replace(/<@([A-Z0-9]+)>/g, "@user").trim();

const fmtTime = (ts?: string) =>
  ts
    ? new Date(Number(ts) * 1000).toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : undefined;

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
  channelId?: string,
  actionToken?: string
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

  // No specific channel requested → open-ended workspace question.
  // Prefer Real-Time Search (semantic, cited). If RTS is unavailable or returns
  // nothing (e.g. sandbox search index), aggregate across all channels the bot
  // is in so the user never has to name a channel.
  if (!id) {
    if (actionToken) {
      try {
        const rts = await rtsSearch(client, query, actionToken);
        if (rts.length) {
          return { channelName: undefined, messages: rts, usedRts: true };
        }
        console.log("[slackSearch] RTS empty; aggregating across bot channels");
      } catch (e) {
        console.warn(`[slackSearch] RTS failed (${(e as Error).message}); aggregating`);
      }
    }
    const agg = await gatherFromAllChannels(client);
    return { channelName: undefined, messages: agg.messages, usedRts: false };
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

  const clean = (t: string) => t.replace(/<@([A-Z0-9]+)>/g, "@user").trim();
  const all = (history.messages ?? []).slice().reverse(); // chronological order

  const messages: NarrateMessage[] = [];
  for (const m of all) {
    if (m.type !== "message") continue;

    const files = (m as any).files as any[] | undefined;
    const isFileShare = m.subtype === "file_share" || (files?.length ?? 0) > 0;
    const hasText = !!m.text?.trim();

    // Skip system noise (channel joins, etc.) but keep file shares.
    if (m.subtype && !isFileShare) continue;
    if (!hasText && !isFileShare) continue;

    const userId = (m as any).user as string | undefined;
    const userName = userId ? await resolveUserName(client, userId) : "someone";
    const time = m.ts
      ? new Date(Number(m.ts) * 1000).toLocaleTimeString("en-US", {
          hour: "2-digit",
          minute: "2-digit",
        })
      : undefined;

    let text = hasText ? clean(m.text!) : "";

    if (isFileShare && files?.length) {
      const kinds = files.map((f) => {
        const mt: string = f.mimetype ?? "";
        const kind = mt.startsWith("image/")
          ? "an image"
          : mt.startsWith("audio/") || mt.startsWith("video/")
            ? "an audio/video clip"
            : "a file";
        return `${kind}${f.name ? ` (${f.name})` : ""}`;
      });
      text = (text ? `${text} — ` : "") + `shared ${kinds.join(", ")}`;

      // Pull Sahaay's own alt-text / transcript from the thread so narration
      // can convey what the image or clip actually contained.
      const desc = await fetchSahaayDescription(client, id, m.ts!);
      if (desc) text += `. Sahaay described it: ${desc}`;
    }

    messages.push({ user: userName, text, time });
  }

  return { channelName: name, messages, usedRts: false };
}

export interface AggregateResult {
  messages: NarrateMessage[];
  stats: { channels: number; messages: number; images: number; clips: number };
}

/**
 * Aggregate recent messages across every channel the bot is a member of,
 * including shared images/clips (with Sahaay's descriptions). Powers both the
 * no-channel narrate path and the proactive daily digest.
 */
export async function gatherFromAllChannels(client: WebClient): Promise<AggregateResult> {
  const memberChannels: { id: string; name: string }[] = [];
  let cursor: string | undefined;
  try {
    do {
      const res = await client.conversations.list({
        types: "public_channel,private_channel",
        limit: 200,
        exclude_archived: true,
        cursor,
      });
      for (const c of res.channels ?? []) {
        if (c.is_member && c.id) memberChannels.push({ id: c.id, name: c.name ?? c.id });
      }
      cursor = res.response_metadata?.next_cursor || undefined;
    } while (cursor);
  } catch (e) {
    console.warn(`[slackSearch] conversations.list failed: ${(e as Error).message}`);
  }

  const oldest = String(Math.floor(Date.now() / 1000) - 24 * 60 * 60);
  const out: NarrateMessage[] = [];
  let images = 0;
  let clips = 0;
  const channelsWithActivity = new Set<string>();

  for (const ch of memberChannels.slice(0, 15)) {
    try {
      const h = await client.conversations.history({ channel: ch.id, oldest, limit: 40 });
      for (const m of (h.messages ?? []).slice().reverse()) {
        if (m.type !== "message") continue;

        const files = (m as any).files as any[] | undefined;
        const isFileShare = m.subtype === "file_share" || (files?.length ?? 0) > 0;
        const hasText = !!m.text?.trim();
        if (m.subtype && !isFileShare) continue;
        if (!hasText && !isFileShare) continue;

        const userId = (m as any).user as string | undefined;
        const userName = userId ? await resolveUserName(client, userId) : "someone";
        let text = hasText ? cleanText(m.text!) : "";

        if (isFileShare && files?.length) {
          const kinds = files.map((f) => {
            const mt: string = f.mimetype ?? "";
            if (mt.startsWith("image/")) {
              images++;
              return `an image${f.name ? ` (${f.name})` : ""}`;
            }
            if (mt.startsWith("audio/") || mt.startsWith("video/")) {
              clips++;
              return `an audio/video clip${f.name ? ` (${f.name})` : ""}`;
            }
            return "a file";
          });
          text = (text ? `${text} — ` : "") + `shared ${kinds.join(", ")}`;
          const desc = await fetchSahaayDescription(client, ch.id, m.ts!);
          if (desc) text += `. Sahaay described it: ${desc}`;
        }

        channelsWithActivity.add(ch.name);
        out.push({ user: `${userName} in #${ch.name}`, text, time: fmtTime(m.ts) });
      }
    } catch {
      /* skip channels we can't read */
    }
  }

  console.log(
    `[slackSearch] aggregated ${out.length} messages from ${channelsWithActivity.size} active channels`
  );
  return {
    messages: out,
    stats: {
      channels: channelsWithActivity.size,
      messages: out.length,
      images,
      clips,
    },
  };
}

const isQuestion = (q: string) =>
  /\?\s*$/.test(q) || /^\s*(what|who|when|where|why|how|which|did|do|does|is|are|can|could|should|would)\b/i.test(q);

/**
 * Reduce a natural-language question to keywords, so RTS uses keyword search
 * (which works on any workspace) instead of semantic search (which requires the
 * gated Slack AI Search feature). Strips question words, stopwords, punctuation.
 */
function toKeywords(q: string): string {
  const stop = new Set([
    "what", "who", "when", "where", "why", "how", "which", "did", "do", "does",
    "is", "are", "was", "were", "can", "could", "should", "would", "the", "a",
    "an", "of", "to", "in", "on", "about", "for", "and", "or", "my", "me", "i",
    "we", "our", "you", "your", "that", "this", "team", "decide", "decided",
    "say", "said", "tell", "happening", "happened", "latest",
  ]);
  return q
    .replace(/<#[^>]+>/g, " ")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1 && !stop.has(w.toLowerCase()))
    .slice(0, 8)
    .join(" ")
    .trim();
}

async function rtsCall(
  client: WebClient,
  query: string,
  actionToken: string
): Promise<{ ok: boolean; messages: NarrateMessage[] }> {
  const res: any = await client.apiCall("assistant.search.context", {
    query,
    action_token: actionToken,
    limit: 20,
  });
  const msgs: any[] = res?.results?.messages ?? [];
  const mapped: NarrateMessage[] = msgs
    .filter((m) => m.content)
    .map((m) => ({
      user: m.author_name || "someone",
      text: String(m.content).replace(/<@([A-Z0-9]+)>/g, "@user"),
      time: m.message_ts
        ? new Date(Number(m.message_ts) * 1000).toLocaleTimeString("en-US", {
            hour: "2-digit",
            minute: "2-digit",
          })
        : undefined,
      permalink: m.permalink,
    }));
  return { ok: !!res?.ok, messages: mapped };
}

/**
 * Real-Time Search (RTS): assistant.search.context. Grounded search across the
 * workspace with citations. Tries the query as given (semantic if it's a
 * question), then falls back to a keyword version — keyword search works without
 * the gated Slack AI Search feature, so RTS returns real results either way.
 */
let capsLogged = false;
async function logSearchCapabilities(client: WebClient, actionToken: string): Promise<void> {
  if (capsLogged) return;
  capsLogged = true;
  try {
    const info: any = await client.apiCall("assistant.search.info", { action_token: actionToken });
    console.log(`[RTS] assistant.search.info: ${JSON.stringify(info).slice(0, 300)}`);
  } catch (e) {
    console.log(`[RTS] assistant.search.info unavailable: ${(e as Error).message}`);
  }
}

async function rtsSearch(
  client: WebClient,
  query: string,
  actionToken: string,
  _contextChannelId?: string
): Promise<NarrateMessage[]> {
  await logSearchCapabilities(client, actionToken);
  const first = await rtsCall(client, query, actionToken);
  console.log(
    `[RTS] query="${query.slice(0, 50)}" ok=${first.ok} results=${first.messages.length}`
  );
  if (first.messages.length > 0) return first.messages;

  // Question returned nothing (likely semantic search needs Slack AI Search).
  // Retry with keywords to use keyword search, which any workspace supports.
  if (isQuestion(query)) {
    const kw = toKeywords(query);
    if (kw && kw.toLowerCase() !== query.toLowerCase()) {
      const second = await rtsCall(client, kw, actionToken);
      console.log(`[RTS] keyword retry="${kw}" ok=${second.ok} results=${second.messages.length}`);
      return second.messages;
    }
  }
  return first.messages;
}

/**
 * Look inside a shared file's thread for the alt-text / transcript reply that
 * Sahaay posted. We identify it by the leading label we always use.
 */
async function fetchSahaayDescription(
  client: WebClient,
  channel: string,
  ts: string
): Promise<string | undefined> {
  try {
    const r = await client.conversations.replies({ channel, ts, limit: 10 });
    for (const rep of r.messages ?? []) {
      const t = rep.text ?? "";
      if (/^(Image description:|Transcript:)/i.test(t)) {
        return t.replace(/^(Image description:|Transcript:)\s*/i, "").slice(0, 600);
      }
    }
  } catch {
    /* thread may not exist yet */
  }
  return undefined;
}
