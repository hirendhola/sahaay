import "dotenv/config";
// Sahaay — accessibility agent for Slack.
import { App } from "@slack/bolt";
import { assistant } from "./listeners/assistant.js";
import { registerAgentSurface } from "./listeners/agentSurface.js";
import { registerFileShared } from "./listeners/fileShared.js";
import { registerMentions } from "./listeners/mentions.js";
import { runDigest } from "./pipelines/digest.js";
import { startScheduler } from "./lib/scheduler.js";
import { getPreferences } from "./lib/memory.js";

function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) {
    console.error(`\n[sahaay] Missing ${name} in .env — cannot start.\n`);
    process.exit(1);
  }
  return v;
}

const app = new App({
  token: requireEnv("SLACK_BOT_TOKEN"),
  appToken: requireEnv("SLACK_APP_TOKEN"),
  socketMode: true,
});

let botUserId = "";
const getBotUserId = () => botUserId;

// Conversational surface. SAHAAY_SURFACE=agent -> the new Agent messaging
// experience (manifest feature agent_view: app_home_opened + app_context_changed
// + plain message.im). Anything else -> classic Assistant split-pane
// (assistant_view). The Slack-side manifest toggle is irreversible, but this
// code runs on either; keep manifest.assistant.json to mint a fresh app if needed.
const surface = (process.env.SAHAAY_SURFACE ?? "assistant").toLowerCase();
if (surface === "agent") {
  console.log("[sahaay] surface: agent_view (Agent messaging experience)");
  registerAgentSurface(app);
} else {
  console.log("[sahaay] surface: assistant_view (Assistant split-pane)");
  app.assistant(assistant);
}

// Channel file uploads: images -> alt-text, audio/video -> transcription.
registerFileShared(app);

// @Sahaay mentions: "simplify" a thread, or show help.
registerMentions(app, getBotUserId);

// Swallow message events we don't explicitly handle so Bolt doesn't warn.
// (Also debug-log DM traffic while stabilizing the agent_view surface.)
app.event("message", async ({ event }) => {
  const e = event as any;
  if (e.channel_type === "im") {
    console.log(
      `[debug] im message: subtype=${e.subtype} bot_id=${e.bot_id} user=${e.user} thread_ts=${e.thread_ts} text="${(e.text ?? "").slice(0, 60)}"`
    );
  }
});

/**
 * Proactive daily digest scheduler (opt-in). Set SAHAAY_DIGEST_USERS to a
 * comma-separated list of user IDs. Fires once per day at SAHAAY_DIGEST_HOUR
 * (default 9). Set SAHAAY_DIGEST_ONSTART=1 to also fire ~8s after boot — handy
 * for demoing the proactive DM without waiting for the hour.
 */
function startDigestScheduler(): void {
  const users = (process.env.SAHAAY_DIGEST_USERS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (users.length === 0) return;

  const defaultHour = Number(process.env.SAHAAY_DIGEST_HOUR ?? 9);
  console.log(
    `[digest] scheduler on for ${users.length} user(s), default ${defaultHour}:00 (per-user override honored).`
  );

  const deliverOne = async (u: string) => {
    try {
      await runDigest(app.client, u);
      console.log(`[digest] delivered to ${u}`);
    } catch (e) {
      console.error(`[digest] failed for ${u}: ${(e as Error).message}`);
    }
  };

  if (process.env.SAHAAY_DIGEST_ONSTART === "1") {
    setTimeout(() => users.forEach((u) => void deliverOne(u)), 8000);
  }

  // Each user fires at their own saved digestHour (else the env default).
  const lastRunDay = new Map<string, number>();
  setInterval(
    () => {
      const now = new Date();
      for (const u of users) {
        const hour = getPreferences(u).digestHour ?? defaultHour;
        if (now.getHours() === hour && lastRunDay.get(u) !== now.getDate()) {
          lastRunDay.set(u, now.getDate());
          void deliverOne(u);
        }
      }
    },
    5 * 60 * 1000
  );
}

(async () => {
  await app.start();
  try {
    const auth = await app.client.auth.test();
    botUserId = (auth.user_id as string) ?? "";
    console.log(`⚡ Sahaay is running (bot user: ${auth.user ?? botUserId}).`);
  } catch {
    console.log("⚡ Sahaay is running (could not resolve bot user id).");
  }
  startDigestScheduler();
  startScheduler(app.client);
})();
