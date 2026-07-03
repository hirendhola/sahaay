import { GoogleGenAI } from "@google/genai";

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  console.error("[gemini] GEMINI_API_KEY missing in environment.");
}

export const ai = new GoogleGenAI({ apiKey: apiKey ?? "" });

// Per build spec. Fallback used automatically if the primary is rate-limited/unavailable.
export const PRIMARY_MODEL = process.env.GEMINI_MODEL ?? "gemini-3.5-flash";
export const FALLBACK_MODEL = process.env.GEMINI_FALLBACK_MODEL ?? "gemini-3.1-flash-lite";

const CALL_TIMEOUT_MS = 30_000;

type Part =
  | { text: string }
  | { inlineData: { data: string; mimeType: string } };

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`Gemini call timed out after ${ms}ms`)), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      }
    );
  });
}

/** Run generateContent with the primary model, falling back on error. Returns response text. */
async function generate(parts: Part[]): Promise<string> {
  const contents = [{ role: "user", parts }];
  const models = [PRIMARY_MODEL, FALLBACK_MODEL];
  let lastErr: unknown;

  for (const model of models) {
    try {
      const res = await withTimeout(
        ai.models.generateContent({ model, contents }),
        CALL_TIMEOUT_MS
      );
      const text = res.text?.trim();
      if (text) return text;
      lastErr = new Error(`Empty response from ${model}`);
    } catch (e) {
      lastErr = e;
      console.warn(`[gemini] model ${model} failed: ${(e as Error).message}`);
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("Gemini generation failed");
}

/** Describe an image for a screen-reader user. */
export async function describeImage(base64: string, mimeType: string): Promise<string> {
  const prompt =
    "Describe this image for a blind professional using a screen reader. " +
    "Produce a clean, well-organized description — NOT one long flat list.\n\n" +
    "Structure it exactly like this:\n" +
    "1. Overview: one short sentence naming the image type and subject.\n" +
    "2. If it is a chart/table/diagram, add labeled sections. Put each section " +
    "label on its own line wrapped in **double asterisks** (e.g. **Key trend**, " +
    "**Axes**, **Data points**). Under each label, put short lines. For data " +
    "points use a compact 'Label → value' style, one per line starting with '• '.\n" +
    "3. Always include a **Key trend** line stating the main takeaway in numbers.\n" +
    "4. If it is a photo or simple screenshot, skip the sections and just give " +
    "1 to 3 short sentences.\n\n" +
    "Include all important visible text and numbers, but group and summarize so it " +
    "reads well — do not dump every value if there are dozens; keep the most " +
    "meaningful ones. No preamble, no 'This image shows'. Use '• ' for bullets " +
    "(never '-' or '*'). Keep it tight and skimmable.";
  return generate([{ text: prompt }, { inlineData: { data: base64, mimeType } }]);
}

export interface Transcription {
  transcript: string;
  summary: string;
}

/** Transcribe audio/video and produce a one-line summary. */
export async function transcribeAudio(base64: string, mimeType: string): Promise<Transcription> {
  const prompt =
    "Transcribe this audio verbatim. Then on a new line after 'SUMMARY:', " +
    "give a one-sentence summary.";
  const raw = await generate([{ text: prompt }, { inlineData: { data: base64, mimeType } }]);

  const idx = raw.indexOf("SUMMARY:");
  if (idx === -1) {
    return { transcript: raw.trim(), summary: "" };
  }
  const transcript = raw.slice(0, idx).trim();
  const summary = raw.slice(idx + "SUMMARY:".length).trim();
  return { transcript, summary };
}

/** Summarize / simplify text in a given style. */
export async function summarize(
  text: string,
  style: "simplify" | "digest" = "simplify"
): Promise<string> {
  const prompt =
    style === "simplify"
      ? "Rewrite the following Slack thread as a plain-language digest for someone who wants " +
        "the gist quickly. Use short sentences and simple words. Start with a one-line summary, " +
        "then bullet the key points and any decisions or action items. No jargon, no preamble.\n\n"
      : "Summarize the following Slack messages clearly and concisely for a screen-reader user. " +
        "Short sentences, no preamble.\n\n";
  return generate([{ text: prompt + text }]);
}

export interface NarrateMessage {
  user: string;
  text: string;
  time?: string;
  permalink?: string;
}

/** Build a screen-reader-friendly narrative from real Slack messages. */
export async function narrate(
  messages: NarrateMessage[],
  question: string,
  channelName?: string
): Promise<string> {
  if (messages.length === 0) {
    return `I couldn't find any recent messages${
      channelName ? ` in #${channelName}` : ""
    } to summarize.`;
  }

  const transcript = messages
    .map((m) => `${m.user}${m.time ? ` [${m.time}]` : ""}: ${m.text}`)
    .join("\n");

  const prompt =
    "You are Sahaay, an accessibility assistant. A user asked: \"" +
    question +
    "\"\n\n" +
    "Using ONLY the Slack messages below, answer in a clear, screen-reader-friendly narrative. " +
    "Structure it as:\n" +
    `Here's what happened${channelName ? ` in #${channelName}` : ""}:\n` +
    "1) ... 2) ... 3) ... (the key discussion points, in plain language)\n" +
    "Decisions: (any decisions made, or 'None noted')\n" +
    "Action items: (any tasks or follow-ups, or 'None noted')\n\n" +
    "Do not invent anything not in the messages. Keep it concise.\n\n" +
    "MESSAGES:\n" +
    transcript;

  return generate([{ text: prompt }]);
}

export interface DigestStats {
  channels: number;
  messages: number;
  images: number;
  clips: number;
}

/**
 * A proactive, screen-reader-friendly daily catch-up across channels.
 * Leads with the volume, then the important updates grouped and skimmable.
 */
export async function digest(
  messages: NarrateMessage[],
  stats: DigestStats,
  styleHint = ""
): Promise<string> {
  if (messages.length === 0) {
    return "You're all caught up. There's no new activity in the channels I can see.";
  }

  const transcript = messages
    .map((m) => `${m.user}${m.time ? ` [${m.time}]` : ""}: ${m.text}`)
    .join("\n");

  const counts =
    `${stats.messages} messages across ${stats.channels} channel(s)` +
    (stats.images ? `, ${stats.images} image(s)` : "") +
    (stats.clips ? `, ${stats.clips} audio/video clip(s)` : "");

  const prompt =
    "You are Sahaay, an accessibility assistant writing a proactive daily catch-up " +
    "for a user who may be blind, low-vision, or deaf. Be warm, brief, and skimmable.\n\n" +
    "Format:\n" +
    "- First line: a one-sentence summary of the volume. You may reference these " +
    `counts: ${counts}.\n` +
    "- Then group the most important updates by channel or theme as short bullet " +
    "points starting with '• '. Where an image or clip was shared, say briefly what " +
    "it contained (the messages already include Sahaay's descriptions/transcripts).\n" +
    "- End with a '**Decisions**' line and an '**Action items**' line (write 'None " +
    "noted' if there are none).\n\n" +
    "Use ONLY the messages below. Do not invent anything. Do not use markdown headers " +
    "or '-'/'*' bullets — only '• '.\n" +
    (styleHint ? `\nReader preferences (follow these): ${styleHint}\n` : "") +
    "\nMESSAGES:\n" +
    transcript;

  return generate([{ text: prompt }]);
}
