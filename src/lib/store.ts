import fs from "node:fs";
import path from "node:path";

// Single JSON-file store shared by the scheduler (reminders) and, from Phase C,
// per-user preferences. No database — just a durable file so state survives
// restarts and redeploys (as long as the host has a writable disk).

export interface Reminder {
  id: string;
  userId: string;
  fireAt: number; // epoch ms
  message: string;
}

export interface Prefs {
  name?: string;
  language?: string;
  verbosity?: "brief" | "detailed";
  format?: "bullets" | "narrative";
  digestHour?: number;
}

interface State {
  reminders: Reminder[];
  prefs: Record<string, Prefs>;
}

const DATA_DIR = path.resolve(process.cwd(), "data");
const STATE_FILE = path.join(DATA_DIR, "state.json");

let state: State = { reminders: [], prefs: {} };
let loaded = false;

function load(): void {
  if (loaded) return;
  loaded = true;
  try {
    if (fs.existsSync(STATE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
      state = {
        reminders: Array.isArray(parsed.reminders) ? parsed.reminders : [],
        prefs: parsed.prefs && typeof parsed.prefs === "object" ? parsed.prefs : {},
      };
      console.log(
        `[store] loaded ${state.reminders.length} reminder(s), ${Object.keys(state.prefs).length} profile(s)`
      );
    }
  } catch (e) {
    console.warn(`[store] load failed, starting fresh: ${(e as Error).message}`);
    state = { reminders: [], prefs: {} };
  }
}

function save(): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
  } catch (e) {
    console.warn(`[store] save failed: ${(e as Error).message}`);
  }
}

// --- Reminders ---

export function getReminders(): Reminder[] {
  load();
  return state.reminders;
}

export function addReminder(r: Reminder): void {
  load();
  state.reminders.push(r);
  save();
}

export function removeReminder(id: string): void {
  load();
  const idx = state.reminders.findIndex((r) => r.id === id);
  if (idx >= 0) {
    state.reminders.splice(idx, 1);
    save();
  }
}

// --- Preferences (wired up in Phase C) ---

export function getPrefs(userId: string): Prefs {
  load();
  return state.prefs[userId] ?? {};
}

export function setPrefs(userId: string, prefs: Prefs): void {
  load();
  state.prefs[userId] = prefs;
  save();
}
