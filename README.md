# Sahaay — an accessibility agent for Slack

**Slack Agent Builder Challenge · "Slack Agent for Good" track**

Sahaay makes any Slack workspace fully usable for blind, low-vision, and deaf employees. It runs entirely in the background over Socket Mode — no tunnels, no public URLs — and posts screen-reader-friendly help directly in-thread.

## What it does

1. **Auto alt-text** — every image posted in a channel gets an AI-generated description as a thread reply within seconds.
2. **Auto transcription** — every audio/video clip (voice notes, huddle clips, uploads) gets a transcript plus a one-line summary in-thread.
3. **Narrate my day** — DM the agent in Slack's Assistant split-pane surface ("What did I miss in #engineering today?") and get a clean narrative built from real Slack messages.
4. **Simplify** — mention `@Sahaay simplify` on any thread for a plain-language digest.

Every reply uses short sentences, meaningful link text, and no emoji walls or ASCII art — accessibility *is* the design.

## Architecture

```mermaid
flowchart TD
    subgraph Slack
      A[Image / audio / video uploaded]
      M["@Sahaay simplify on a thread"]
      D[User asks in Assistant pane]
    end

    A -->|file_shared| R[fileShared router + dedup]
    R -->|image| ALT[altText pipeline]
    R -->|audio/video| TR[transcribe pipeline]
    M -->|app_mention| SIM[simplify pipeline]
    D -->|Assistant userMessage| NAR[narrate pipeline]

    ALT --> Q[p-queue concurrency 2]
    TR --> Q
    SIM --> Q
    NAR --> SS[searchSlack: conversations.history]

    Q --> G[Gemini gemini-3.5-flash]
    SS --> G
    G --> B[Block Kit reply in-thread]
    B --> Slack
```

- **Runtime:** Node 22+ / TypeScript (tsx)
- **Slack:** `@slack/bolt` v4, Socket Mode
- **AI:** Gemini (`gemini-3.5-flash`, fallback `gemini-3.1-flash-lite`) via `@google/genai` — one model for vision, audio, and text
- **Queue:** in-process `p-queue` (concurrency 2). No database, no Redis — durable state (reminders, user profiles, channel counters) lives in a single JSON file, `data/state.json`.

## Setup

```bash
npm install
cp .env.example .env   # then fill in the three keys
npm run dev
```

### Environment (`.env`)

| Var | Where to get it |
|---|---|
| `GEMINI_API_KEY` | https://aistudio.google.com/apikey |
| `SLACK_BOT_TOKEN` | api.slack.com/apps → your app → OAuth & Permissions (`xoxb-...`) |
| `SLACK_APP_TOKEN` | Basic Information → App-Level Tokens, scope `connections:write` (`xapp-...`) |

Optional: `GEMINI_MODEL` / `GEMINI_FALLBACK_MODEL` to override model names.

### Creating the Slack app

1. api.slack.com/apps → **Create New App** → **From a manifest** → pick your workspace.
2. Paste `manifest.json` → Create → **Install to Workspace**.
3. Copy the bot token and generate an app-level token with `connections:write` (see table above).
4. Invite the bot to a channel: `/invite @Sahaay`.

## Scripts

- `npm run dev` — run with hot reload (tsx watch)
- `npm start` — run once
- `npm run typecheck` — `tsc --noEmit`

## Why "Agent for Good"

Over 1.3 billion people live with a significant disability. Workplace chat is where teams actually coordinate — and images without alt-text, voice notes without transcripts, and dense threads without summaries lock people out of it every day. Sahaay closes that gap automatically, for the whole workspace, with zero effort from the people it helps.
