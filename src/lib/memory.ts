// Per-user accessibility preferences, persisted via the shared store so they
// survive restarts. Injected into the agent prompt, the digest, and alt-text.
import { getPrefs, setPrefs, type Prefs } from "./store.js";

export type { Prefs };

export function getPreferences(userId: string): Prefs {
  return getPrefs(userId);
}

/** Set a known preference. Unknown keys are ignored (returns updated prefs). */
export function rememberPreference(userId: string, key: string, value: string): Prefs {
  const p: Prefs = { ...getPrefs(userId) };
  const k = key.toLowerCase().trim();
  switch (k) {
    case "name":
      p.name = value.trim();
      break;
    case "language":
    case "lang":
      p.language = value.trim();
      break;
    case "verbosity":
      p.verbosity = /brief|short|concise/i.test(value) ? "brief" : "detailed";
      break;
    case "format":
      p.format = /narrat|paragraph|prose/i.test(value) ? "narrative" : "bullets";
      break;
    case "digesthour":
    case "digest_hour": {
      const h = parseInt(value, 10);
      if (!Number.isNaN(h) && h >= 0 && h <= 23) p.digestHour = h;
      break;
    }
    default:
      break;
  }
  setPrefs(userId, p);
  return p;
}

/** Third-person summary of prefs, for the agent's system prompt. */
export function describePrefs(userId: string): string {
  const p = getPreferences(userId);
  const parts: string[] = [];
  if (p.name) parts.push(`Their name is ${p.name}.`);
  if (p.language) parts.push(`They prefer responses in ${p.language}.`);
  if (p.verbosity) parts.push(`They prefer ${p.verbosity} answers.`);
  if (p.format) parts.push(`They prefer a ${p.format} format.`);
  return parts.join(" ");
}

/** Imperative style instruction, for shaping non-agent outputs (e.g. the digest). */
export function styleInstruction(userId: string): string {
  const p = getPreferences(userId);
  const parts: string[] = [];
  if (p.language && !/english/i.test(p.language)) {
    parts.push(`Write the response in ${p.language}.`);
  }
  if (p.verbosity === "brief") parts.push("Keep it very brief — only the most important points.");
  if (p.format === "narrative") parts.push("Use flowing sentences rather than bullet points.");
  if (p.name) parts.push(`Address the reader as ${p.name} where natural.`);
  return parts.join(" ");
}
