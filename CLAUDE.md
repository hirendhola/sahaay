# SAHAAY — Autonomous Build Spec for Claude Code

You are building **Sahaay**, an accessibility agent for Slack, in a single overnight sprint (~10 hours) for the Slack Agent Builder Challenge (deadline July 14, 2026), targeting the **"Slack Agent for Good"** track ($8,000 first prize).

Read this entire file before writing any code. Follow it exactly. Do not invent scope. Do not add features not listed here. When in doubt, choose the simpler option that ships.

---

## 1. MISSION (what this product is)

Sahaay makes any Slack workspace fully usable for blind, low-vision, and deaf employees:

1. **Auto alt-text** — every image posted in a channel gets an AI-generated image description posted as a thread reply within seconds.
2. **Auto transcription** — every audio/video clip (Slack voice notes, huddle clips, uploaded audio) gets a transcript + one-line summary posted in-thread.
3. **"Narrate my day"** — a user DMs the agent (via Slack's Assistant split-pane surface) things like "what did I miss in #engineering today" and gets a clean, screen-reader-friendly narrative built from real Slack messages.
4. **Simplify** — user replies to the bot or mentions it on any thread with "simplify" and gets a plain-language digest of that thread.

Judging criteria we optimize for: Technological Implementation (we use Slack AI/agent surfaces + RTS API), Design (accessibility IS the design), Potential Impact (1.3B people with disabilities), Quality of Idea.

---

## 2. WHAT THE HUMAN (Hiren) HAS ALREADY PROVIDED / WILL PROVIDE

Check these exist before starting. If any is missing, STOP and report exactly which one you need.

- [ ] Node.js 22+ installed (`node -v`)
- [ ] Slack CLI installed (`slack version`) — if missing, tell Hiren to run: `curl -fsSL https://downloads.slack-edge.com/slack-cli/install.sh | bash`
- [ ] Slack CLI authenticated (`slack auth list` shows his developer sandbox) — LOGIN IS INTERACTIVE (browser), so Hiren must run `slack login` himself. You cannot do this.
- [ ] `.env` file in project root containing:
  - `GEMINI_API_KEY=...` (Hiren provides — Google AI Studio key)
  - `SLACK_BOT_TOKEN=xoxb-...` (obtained after app install — see Phase 1)
  - `SLACK_APP_TOKEN=xapp-...` (app-level token with `connections:write` scope — see Phase 1)
- [ ] A test channel in the sandbox (e.g. `#sahaay-test`) with the bot invited

If you can create the Slack app + tokens via `slack create` / `slack run` flows non-interactively, do it. If a step requires a browser, print the exact URL and exact instructions for Hiren, then wait.

---

## 3. TECH STACK (final — no substitutions)

| Layer | Choice | Notes |
|---|---|---|
| Runtime | Node 22 + TypeScript (tsx for dev) | NOT Bun tonight. NOT Deno. |
| Slack framework | `@slack/bolt` (latest v4+, JavaScript/TypeScript) | Socket Mode ON |
| Transport | **Socket Mode** | Zero tunnels, zero public URLs. `SLACK_APP_TOKEN` required. |
| AI (everything) | **Gemini API, model `gemini-3.5-flash`** via `@google/genai` SDK | One model handles vision (alt-text), audio (transcription), and text (summaries/narration). Fallback model if rate-limited: `gemini-3.1-flash-lite`. Use the standard `generateContent` method — do NOT use the Interactions API tonight. |
| Slack data for narration | RTS API method `assistant.search.context` if available on the sandbox; **fallback: `conversations.history` + `conversations.replies` via Web API** | Build the fallback FIRST. RTS is a bonus if the sandbox supports it. Wrap both behind one function `searchSlack(query, channel?)`. |
| Queue | `p-queue` (concurrency 2) in-process | NO Redis. NO BullMQ. NO database. |
| State | In-memory `Map` only | Nothing persists. That's fine. |
| Blocks | Slack Block Kit (section, context, divider blocks) | Every bot reply must be screen-reader friendly: short sentences, no emoji walls, no ASCII art, meaningful link text. |

Dependencies to install (exact):
```
npm i @slack/bolt @google/genai p-queue dotenv
npm i -D typescript tsx @types/node
```

---

## 4. SLACK APP MANIFEST REQUIREMENTS

The app manifest must include:

- **Agents/Assistant feature enabled** (`assistant_view`) — this gives the split-pane surface. Scope `assistant:write` is added automatically when enabled.
- Bot token scopes: `assistant:write`, `chat:write`, `files:read`, `channels:history`, `channels:read`, `groups:history`, `im:history`, `im:read`, `im:write`, `mpim:history`, `app_mentions:read`, `reactions:write`, `users:read`, `search:read.public` (only if RTS available; omit if manifest validation rejects it)
- Event subscriptions (Socket Mode): `file_shared`, `message.channels`, `message.im`, `app_mention`, `assistant_thread_started`, `assistant_thread_context_changed`
- Interactivity: enabled (for suggested prompts)

If `slack create agent` templates are available, scaffold from the **Bolt for JavaScript starter agent** template and modify. If template scaffolding fails or requires interaction you can't complete, build the Bolt app from scratch — it's ~40 lines of boilerplate and you know it.

---

## 5. PROJECT STRUCTURE (build exactly this)

```
sahaay/
├── manifest.json
├── .env                      # gitignored; Hiren fills keys
├── .env.example
├── package.json
├── tsconfig.json
├── PROGRESS.md               # you maintain this — see §8
├── README.md                 # written in Phase 5
├── src/
│   ├── app.ts                # Bolt init (Socket Mode) + Assistant middleware + listener registration
│   ├── listeners/
│   │   ├── fileShared.ts     # routes new files: image → altText, audio/video → transcribe
│   │   ├── mentions.ts       # @Sahaay mention in a thread → simplify that thread
│   │   └── assistant.ts      # Assistant surface: thread started → suggested prompts; user message → narrate
│   ├── pipelines/
│   │   ├── altText.ts
│   │   ├── transcribe.ts
│   │   ├── simplify.ts
│   │   └── narrate.ts
│   ├── lib/
│   │   ├── gemini.ts         # one client; functions: describeImage(buf, mime), transcribeAudio(buf, mime), summarize(text, style), narrate(messages[], question)
│   │   ├── slackFiles.ts     # downloadSlackFile(url_private_download) with Authorization: Bearer <bot token>
│   │   ├── slackSearch.ts    # searchSlack() — conversations.history fallback first, RTS if available
│   │   └── queue.ts          # shared p-queue instance
│   └── blocks/
│       └── replies.ts        # Block Kit builders: altTextBlock(), transcriptBlock(), narrationBlock()
```

---

## 6. CRITICAL GOTCHAS (violating any of these wastes an hour at 3am)

1. **Slack file downloads**: `file.url_private_download` returns an HTML login page unless you send header `Authorization: Bearer ${SLACK_BOT_TOKEN}`. Always fetch with that header, get an ArrayBuffer.
2. **Dedup file events**: `file_shared` can fire multiple times and `message` events with `subtype: file_share` overlap it. Keep a `Set<string>` of processed file IDs (cap at 500, FIFO eviction). Process each file exactly once.
3. **Ignore the bot's own messages**: check `event.bot_id` / `event.user !== botUserId` in every message listener or you will create an infinite loop.
4. **Gemini media input**: send images/audio as inlineData `{ inlineData: { data: base64, mimeType } }` parts alongside the text prompt. Slack voice notes are typically `audio/mp4` (m4a) or `audio/webm` — pass the file's real `mimetype` from the Slack file object. Files > 20MB: skip with a polite thread reply ("file too large to process").
5. **Reactions as status**: add 👀 reaction when processing starts, ✅ when the reply is posted, ⚠️ on failure. Use `reactions.add`. Never crash the app on a pipeline failure — catch, log, react ⚠️, post a short apology in thread.
6. **Assistant surface**: on `assistant_thread_started`, set suggested prompts (e.g. "What did I miss in #sahaay-test today?", "Summarize my unread threads", "How do you help?"). Use Bolt's Assistant class / `assistant.threads.setSuggestedPrompts`. Set a status ("thinking…") while narrating.
7. **RTS may not exist on this sandbox.** `searchSlack()` must work fully on `conversations.history`. Parse the channel name out of the user's question ("#engineering" → resolve via `conversations.list`), pull last 24h of messages (or last 100), resolve user IDs to display names via `users.info` (cache in a Map), then hand to Gemini. If `assistant.search.context` succeeds, prefer it and note it in PROGRESS.md.
8. **Alt-text prompt quality matters** — this is the demo. Prompt Gemini: "Describe this image for a blind professional using a screen reader. One to three sentences. Lead with the image type (chart/photo/screenshot/diagram). Include all text visible in the image. State data trends in numbers if it is a chart. No preamble, no 'This image shows'."
9. **Transcript prompt**: "Transcribe this audio verbatim. Then on a new line after 'SUMMARY:', give a one-sentence summary." Parse on `SUMMARY:`.
10. **Keep every Gemini call under 30s** with an AbortController timeout; on timeout react ⚠️ and move on.

---

## 7. BUILD PHASES (execute in order; each has a definition of done)

### Phase 0 — Preflight (target: 20 min)
- Verify checklist in §2. Report missing items and STOP if blockers.
- Scaffold project, tsconfig, install deps, `.env.example`, git init.
- **Done when**: `npx tsx src/app.ts` starts and connects via Socket Mode (or you've printed exact manual steps Hiren must do to mint tokens).

### Phase 1 — App online (target: 40 min)
- manifest.json per §4. Create/link app via Slack CLI if possible; otherwise print manifest JSON and instruct Hiren to paste it at api.slack.com/apps → create app from manifest → install to sandbox → copy bot token + create app-level token with `connections:write`.
- Bolt app boots, responds to a DM "ping" with "pong ✅" .
- **Done when**: pong works in the sandbox.

### Phase 2 — Pipeline: alt-text (target: 90 min) ← HIGHEST PRIORITY
- fileShared listener → image mimetypes (`image/png`, `image/jpeg`, `image/gif`, `image/webp`) → download → Gemini describeImage → thread reply via Block Kit: bold "Image description:" + description + context block "Generated by Sahaay for screen-reader users".
- 👀/✅/⚠️ reaction flow.
- **Done when**: posting a chart screenshot in #sahaay-test yields alt-text in-thread in <15s.

### Phase 3 — Pipeline: transcription (target: 60 min)
- Same listener, audio/video mimetypes (`audio/*`, `video/mp4`, `video/quicktime`, `video/webm`) → transcribeAudio → thread reply: "Transcript:" + text + "Summary:" + one-liner.
- **Done when**: a Slack voice note gets a correct transcript in-thread.

### Phase 4 — Assistant surface: narrate + simplify (target: 2.5 h)
- Assistant middleware: suggested prompts on thread start; user question → searchSlack → narrate() → streamed/normal reply, structured as: "Here's what happened in #channel: 1) … 2) … 3) …. Decisions: …. Action items mentioning you: …"
- @mention "simplify" on any thread → fetch `conversations.replies` → simplify() → plain-language digest in-thread.
- **Done when**: "what did I miss in #sahaay-test today" returns a grounded narrative of real messages, and simplify works on a long thread.

### Phase 5 — Polish + handoff (target: 60 min)
- README.md: what it is, setup, env vars, run instructions, architecture (mermaid diagram), track statement (Agent for Good — accessibility impact).
- `npm run dev` (tsx watch) and `npm start` scripts.
- Graceful error text everywhere. Final pass: no crash on unknown file type, empty channels, missing perms.
- **Done when**: fresh clone + `.env` + `npm i` + `npm run dev` = working agent.

### Explicitly OUT OF SCOPE (do not build)
Databases, Redis, Docker, deployment configs, OAuth multi-workspace install flow, tests beyond one smoke test, user settings, i18n, canvases, slash commands, MCP server hosting, anything not in Phases 0–5.

---

## 8. PROGRESS REPORTING PROTOCOL (mandatory)

Maintain `PROGRESS.md` at repo root. Update it at the END of every phase and whenever blocked. Format:

```
# Sahaay Build Progress
Overall: ▓▓▓▓▓▓░░░░ 60%

## Phase status
- [x] Phase 0 — Preflight (done 23:40)
- [x] Phase 1 — App online (done 00:15)
- [x] Phase 2 — Alt-text (done 01:45) — tested with 3 images ✅
- [ ] Phase 3 — Transcription (IN PROGRESS)
- [ ] Phase 4 — Narrate + simplify
- [ ] Phase 5 — Polish

## What just happened
<2–4 bullet summary of the last phase: what was built, what was tested, result>

## Blockers needing Hiren
<exact action needed, or "none">

## Next
<the very next task>
```

Also print this same summary to the console/chat at each phase boundary. Weights for "Overall %": Phase 0 = 10, 1 = 15, 2 = 25, 3 = 15, 4 = 25, 5 = 10.

When blocked on a human-only step (browser login, token pasting, posting a test voice note), say exactly: **"BLOCKED — need you to: <one precise action>"** and continue any parallel work that doesn't depend on it.

## 9. TESTING PROTOCOL

You cannot post voice notes or images into Slack yourself. After Phases 2, 3, and 4, ask Hiren to perform the test action (post an image / send a voice note / ask the assistant a question) and confirm. One round-trip per phase. Log outcomes in PROGRESS.md.

Ship the three pipelines. Nothing else matters tonight.
