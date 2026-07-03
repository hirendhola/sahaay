import "dotenv/config";
import { App } from "@slack/bolt";
import { assistant } from "./listeners/assistant.js";
import { registerFileShared } from "./listeners/fileShared.js";
import { registerMentions } from "./listeners/mentions.js";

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

// Assistant (split-pane) surface: narration + suggested prompts + ping.
app.assistant(assistant);

// Channel file uploads: images -> alt-text, audio/video -> transcription.
registerFileShared(app);

// @Sahaay mentions: "simplify" a thread, or show help.
registerMentions(app, getBotUserId);

// Swallow message events we don't explicitly handle so Bolt doesn't warn.
app.event("message", async () => {});

(async () => {
  await app.start();
  try {
    const auth = await app.client.auth.test();
    botUserId = (auth.user_id as string) ?? "";
    console.log(`⚡ Sahaay is running (bot user: ${auth.user ?? botUserId}).`);
  } catch {
    console.log("⚡ Sahaay is running (could not resolve bot user id).");
  }
})();
