// Per-user accessibility preferences. In-memory for Phase A; Phase C adds JSON
// persistence and deeper injection (digest, alt-text style, etc.).

export interface Prefs {
  name?: string;
  language?: string;
  verbosity?: "brief" | "detailed";
  format?: "bullets" | "narrative";
  digestHour?: number;
}

const store = new Map<string, Prefs>();

export function getPreferences(userId: string): Prefs {
  return store.get(userId) ?? {};
}

/** Set a known preference. Unknown keys are ignored (returns current prefs). */
export function rememberPreference(userId: string, key: string, value: string): Prefs {
  const p: Prefs = { ...(store.get(userId) ?? {}) };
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
  store.set(userId, p);
  return p;
}

/** Human-readable summary of a user's prefs for injecting into prompts. */
export function describePrefs(userId: string): string {
  const p = getPreferences(userId);
  const parts: string[] = [];
  if (p.name) parts.push(`Their name is ${p.name}.`);
  if (p.language) parts.push(`They prefer responses in ${p.language}.`);
  if (p.verbosity) parts.push(`They prefer ${p.verbosity} answers.`);
  if (p.format) parts.push(`They prefer a ${p.format} format.`);
  return parts.join(" ");
}
