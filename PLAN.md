# SAHAAY 2.0 — "Real Agent" Upgrade Plan

Goal: transform Sahaay from event-pipelines into a genuine autonomous agent —
tool-using, multi-step, memory-having, action-taking — and win the Agent for
Good track. This plan is written to be executed by Claude (Opus) in order.
Deadline: July 14. Budget: ~5–6 working sessions.

**Prime directive: never break what already works.** Every phase lands behind
the existing features. The current pipelines (alt-text, transcribe, simplify,
digest) stay untouched — the agent loop is added AROUND them.

---

## THE THESIS (why this wins)

Today every "assistant" in Slack answers questions. Almost none of them ACT.
The winning demo moment is watching Sahaay *work*:

> User: "Find what the team decided about pricing this week, explain it in
> plain language, and remind me about the solar meeting 30 minutes before."
>
> Sahaay (status updates streaming live):
>   → searching messages…
>   → reading #sahaay-test…
>   → found the decision, simplifying…
>   → scheduling your reminder for 4:30 PM…
>
> Sahaay: "Pricing is locked: $29/mo Pro, $99/mo Business. In plain terms: …
> ✅ I'll DM you at 4:30 PM before the solar meeting."

ONE message → search + read + reason + summarize + schedule an autonomous
future action. That is agent behavior no judge will confuse with a chatbot.
For a blind user, this is transformational: the entire workspace operated by
voice-dictated natural language, hands-free, eyes-free.

---



## PHASE A — The Agent Core (the 100x). ~1 session. HIGHEST PRIORITY.

Build `src/agent/` — a Gemini function-calling loop that powers the assistant
surface. Replace the current "intent regex" routing in `listeners/assistant.ts`
with: every user message goes to the agent loop.

### A1. Tool registry (`src/agent/tools.ts`)

Define each tool as { declaration (Gemini FunctionDeclaration), execute(args, ctx) }.
`ctx` carries { client, userId, channelId, actionToken, say, setStatus }.

Tools (all wrap code we ALREADY have — this is assembly, not invention):


| Tool                                                    | Wraps                            | Purpose                                 |
| ------------------------------------------------------- | -------------------------------- | --------------------------------------- |
| `search_messages(query, channel?)`                      | searchSlack (RTS + fallback)     | semantic/keyword find                   |
| `read_channel(channel_name, hours)`                     | conversations.history path       | full recent context                     |
| `read_thread(channel_id, ts)`                           | conversations.replies            | dig into a thread                       |
| `list_my_channels()`                                    | conversations.list is_member     | agent self-orientation                  |
| `catch_me_up()`                                         | buildDigest                      | full workspace digest                   |
| `describe_file(file_id)`                                | altText/transcribe pipelines     | describe any older image/clip on demand |
| `simplify(text)`                                        | summarize(style=simplify)        | plain-language rewrite                  |
| `schedule_reminder(iso_time_or_minutes, message)`       | NEW (Phase B)                    | autonomous future action                |
| `remember_preference(key, value)` / `get_preferences()` | NEW (Phase C)                    | memory                                  |
| `send_dm_to_me(text)`                                   | conversations.open + postMessage | deliver results out-of-pane             |




### A2. The loop (`src/agent/loop.ts`)

- `runAgent(userMessage, ctx)`:
  1. Build contents: system prompt (below) + short conversation history for
    this assistant thread (keep last ~10 turns in an in-memory Map keyed by
     thread ts) + user message.
  2. Call Gemini `generateContent` with `tools: [{functionDeclarations}]`.
  3. If response has functionCalls: for each — `setStatus("is <verb>ing…")`
    (live narration of actions = the demo magic), execute, append
     functionResponse parts, loop (max 6 iterations, 60s total budget).
  4. When plain text returns → final answer via Block Kit.
- Guardrails: max 6 tool calls; every tool result truncated to ~4k chars;
try/catch per tool returning `{error}` to the model so it can recover; final
fallback message if loop exhausts.
- Log every step: `[agent] tool=search_messages args={...} ms=...` — these
logs go in the demo video's "under the hood" beat.



### A3. System prompt (`src/agent/prompt.ts`)

Identity: "You are Sahaay, an accessibility agent for blind, low-vision, and
deaf professionals. You act, not just answer." Rules: always ground answers in
tool results, never invent; screen-reader-friendly output (short sentences,
'• ' bullets, no markdown headers); state what you did ("I searched X, read
Y"); offer a next action when natural; if a tool errors, adapt and try another
route. Include user's stored preferences in the prompt (Phase C).

### A4. Wire-in

`listeners/assistant.ts` userMessage → `runAgent`. Keep "ping" smoke test.
Keep threadStarted prompts but upgrade suggested prompts to agentic examples:

- "Catch me up on everything"
- "What did the team decide about pricing? Explain it simply."
- "Remind me 30 minutes before the next meeting mentioned in #sahaay-test"

**Definition of done:** the pricing+simplify+reminder compound demo above works
end-to-end with live status updates, and simple questions still answer fast.
Model note: use gemini-3.5-flash for the loop (function calling); if flaky,
try temperature 0. Verify @google/genai SDK function-calling API shape from
its README (npm) before coding — do not guess the field names.

---



## PHASE B — Autonomous actions: scheduler upgrade. ~0.5 session.

The digest scheduler proves we can act unprompted. Generalize it:

- `src/lib/scheduler.ts`: in-memory job list `{id, userId, fireAt, message}`,
checked every 30s. `schedule_reminder` tool adds jobs. On fire → DM user via
runDigest-style conversations.open. Log + ✅ confirmation when scheduled.
- Also allow "channel-watch" jobs later if time permits (e.g. "tell me when
someone posts in #releases") — via a Set checked in the message listener.
ONLY if time remains after Phase E.
- Persistence: JSON file `data/state.json` (load on boot, save on change).
Survives restarts — judges may poke the sandbox at odd hours.

**DoD:** "remind me in 2 minutes to stretch" → 2 minutes later a DM arrives.

---



## PHASE C — Memory & personal accessibility profiles. ~0.5 session.

The Pi-like touch: Sahaay remembers who you are and adapts.

- `src/lib/memory.ts`: per-user prefs in the same `data/state.json`:
`{ language?, verbosity? (brief|detailed), format? (bullets|narrative),    digestHour?, name? }`.
- Tools `remember_preference` / `get_preferences` (Phase A registry).
- Inject prefs into: agent system prompt, digest generation, alt-text style.
e.g. "Remember: I prefer Hindi" → future alt-text/digests append a Hindi
translation. "Keep things brief" → shorter outputs everywhere.
- Digest hour honored per-user (replaces the single env hour when set).

**DoD:** "call me Hiren and answer briefly from now on" → next answer uses the
name and is visibly shorter; survives an app restart.

---



## PHASE D — Accessibility Guardian (proactive channel presence). ~0.5 session.

Make Sahaay visibly agentic INSIDE channels, not just in DMs:

- Weekly/on-demand "accessibility report" for a channel: % images described,
clips transcribed, threads simplified (compute from what Sahaay processed —
we already track processed file IDs; extend the Set to a small counter map).
- `@Sahaay report` in a channel → posts the scorecard. Fun stat for the video:
"This week: 12 images described, 4 clips transcribed, ~45 minutes of
listening time returned to the team."
- Cheap, high demo value; reuses existing counters.

**DoD:** `@Sahaay report` posts a real scorecard from live counters.

---



## PHASE E — agent_view migration (the platform-signal play). ~1 session. DO LAST.

Irreversible toggle — so it goes LAST, after a full git commit + demo backup
recording of everything working on assistant_view.

1. Commit everything. Record a full backup demo run first (insurance).
2. Flip manifest: `assistant_view` → `agent_view`, `assistant_description` →
  `agent_description`; events: swap assistant_thread_* for `app_home_opened`
   (check `event.tab === 'messages'`) + `app_context_changed`.
3. Rewrite `listeners/assistant.ts` → `listeners/agentSurface.ts`: manual
  handlers replacing Bolt's Assistant class (thread start = app_home_opened;
   context = app_context_changed payload; suggested prompts via
   `assistant.threads.setSuggestedPrompts`; status via
   `assistant.threads.setStatus`).
4. Retest EVERYTHING (all 4 pipelines + agent loop + digest).
5. If anything is broken and not fixable in 2 hours → we still have the
  backup recording; the writeup says "built on Slack's newest agent surface."

**Why bother:** Slack judges will notice apps on the current vs deprecated
surface. Top-bar entry + persistent side-pane is also genuinely better UX for
accessibility (fewer clicks, always docked). Helps Best UX ($2k) too.

---



## PHASE F2 — DEPLOYMENT (MANDATORY, not optional polish). ~0.5 session.

Judging period is July 14–Aug 6 and judges test the LIVE sandbox. The app
currently runs on Hiren's laptop — that is a disqualifying single point of
failure. Deploy the Node process to an always-on host BEFORE submitting:

- Socket Mode = no inbound URL needed; any host that runs `node` 24/7 works.
- Recommended: Railway or Render (simple env-var config, free/cheap tier).
- Steps: push repo to GitHub (private ok) → connect host → set env vars
(GEMINI_API_KEY, SLACK_BOT_TOKEN, SLACK_APP_TOKEN, digest vars) → start
command `npm start` → verify it stays up 24h and reconnects after restarts.
- Keep `data/state.json` persistence in mind (host must have a writable disk,
or accept state reset on redeploy — acceptable for judging).
- CLAUDE.md's "no deployment configs" ruleliveness overrides the overnight-sprint scoping.

 is OBSOLETE for this — judged


## PHASE F — The demo video + submission (win or lose happens HERE). ~1 session.

Update SUBMISSION.md script to the agentic arc:

1. 0:00 Problem (15s, screen reader audibly failing on an image = visceral)
2. 0:15 Alt-text + transcript (fast cuts, 35s)
3. 0:50 THE COMPOUND COMMAND (search+simplify+schedule with live status) (40s)
4. 1:30 Proactive morning digest DM arriving unprompted, describing what was
  INSIDE images/audio (30s)
5. 2:00 Memory: "answer in Hindi from now on" → it does, everywhere (20s)
6. 2:20 Guardian report + architecture flash + close (40s)

Submission copy upgrades: "Sahaay is an autonomous agent with a tool-calling
loop over 10 Slack tools, per-user memory, scheduled autonomous actions, and
Slack AI agent surface + RTS integration (with graceful fallback)."

Also: grant sandbox access to [slackhack@salesforce.com](mailto:slackhack@salesforce.com) + [testing@devpost.com](mailto:testing@devpost.com),
export mermaid diagram as image, seed the sandbox with realistic content in
2-3 channels (different topics, images, voice notes) so judges who poke around
see it working live.

---



## FINAL WEEK CHECKLIST (updated July 9 from official announcements)

**HARD DEADLINE: July 13, 2026, 5:00 PM PT = July 14, 5:30 AM IST.** Not July 14 PT.
Submit by **July 11** — early submissions get a Devpost pre-review that flags
eligibility problems while there's still time to fix them.

Non-negotiable submission mechanics (from organizer posts, in priority order):

1. **Judge access to the sandbox** — invite `slackhack@salesforce.com` AND
   `testing@devpost.com` as **Member (not Guest)**. Sandboxes cap at **8 users**
   and ship with 7 placeholder users; deactivate placeholders at the
   **Organization level** (org name top-left → Tools & settings → Organization
   settings → People → Members → deactivate demo users), NOT workspace-level
   remove. Confirm both emails appear in the member list before submitting.
2. **Architecture diagram is a required upload** — a real visual image file
   uploaded via the Devpost file-upload field (NOT the image carousel, NOT the
   mermaid block in README). Export the README mermaid (extended with the agent
   loop, RTS, scheduler, state.json) via Excalidraw/draw.io/mermaid.live → PNG.
   It must show: Slack surfaces → Bolt app → agent loop → tools → Gemini + RTS →
   Block Kit replies, plus scheduler/state.json.
3. **Video**: <3 min, judges may stop at 3:00 — demo in the first 60 seconds,
   problem hook in the first 15. Upload to YouTube **≥24h before deadline**
   (processing delays are real), verify it plays in an incognito window.
4. **Text description**: first paragraph must answer *what it does, who it's
   for, why it matters*. Write it in Hiren's own voice — judges explicitly
   flag AI-boilerplate descriptions. Be specific about impact ("every image
   described in <15s, zero effort from the poster" beats "helps disabled users").
5. **Name**: "Sahaay" is good — human, memorable. Say in the description that
   it's Hindi for "help/support"; that's a memorable detail judges keep.
6. **Sandbox seeding**: 2–3 channels with realistic content (topics, images,
   voice notes, a long thread) so judges who poke around see it working live.
   Bot must be invited to those channels; app must be running 24/7 (Phase F2).

Judging: July 14 – Aug 6. The deployed app must stay up the whole window.

---

## EXECUTION ORDER & BUDGET


| #   | Phase                  | Sessions | Risk                          | Payoff                             |
| --- | ---------------------- | -------- | ----------------------------- | ---------------------------------- |
| 1   | A — Agent core         | 1        | med (SDK function-call shape) | 100x — the whole thesis            |
| 2   | B — Scheduler/actions  | 0.5      | low                           | autonomy proof                     |
| 3   | C — Memory/profiles    | 0.5      | low                           | Pi-like personal feel              |
| 4   | D — Guardian report    | 0.5      | low                           | channel presence + stats for video |
| 5   | F — Video + submission | 1        | zero                          | where winning actually happens     |
| 6   | E — agent_view         | 1        | HIGH (irreversible)           | platform signal; only if 1–5 done  |


Cut lines if time runs short: drop E first, then D. Never cut F.

## HARD RULES FOR THE EXECUTING SESSION

- Verify `@google/genai` function-calling API from the installed package's
types/README before writing the loop. Do not code from memory.
- Commit working state before each phase (git already initialized).
- Keep p-queue for media; the agent loop runs outside it.
- Every new output path goes through the mrkdwn sanitizer in blocks/replies.ts.
- Test with Hiren after each phase (one round-trip each), update PROGRESS.md.
- No databases, no Docker, no new heavy deps. JSON-file persistence only.

