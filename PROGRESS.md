# Sahaay Build Progress
Overall: ▓▓▓▓▓▓▓▓░░ 82%

## Phase status
- [x] Phase 0 — Preflight (Node 24, deps installed, typecheck clean, Gemini verified)
- [x] Phase 1 — App online (CONNECTED via Socket Mode, bot user `sahaay`)
- [x] Phase 2 — Alt-text (TESTED ✅ — structured, screen-reader-friendly output)
- [x] Phase 3 — Transcription (TESTED ✅ — verbatim transcript + summary)
- [x] Phase 4 — Narrate + simplify (narrate TESTED ✅ both channel-specific and open-ended)
- [x] Bonus — Proactive daily digest (built; on-demand "catch me up" + optional scheduler)
- [x] Bonus — RTS API integrated (calls assistant.search.context; blocked on Slack provisioning)
- [ ] Phase 5 — Final polish + demo video

## Decision log
- Kept classic `assistant_view` (NOT the new irreversible `agent_view`) — Bolt v4's
  Assistant class supports assistant_view directly; agent_view would need a rewrite.
  (Optional final upgrade for scoring — do last.)
- Channel name is OPTIONAL for narrate: mention → RTS → aggregate-across-all-channels.
- RTS root cause: assistant.search.context returns ok=true, 0 results because Slack AI
  Search is NOT provisioned on the free sandbox (Enterprise-gated feature). Code is
  correct; requested provisioning via Slack Developer Program. Fallback covers it.

## What just happened
- Built the proactive daily digest: reuses cross-channel aggregation (now media-aware —
  counts images/clips and includes Sahaay's own descriptions). On-demand via "catch me
  up" in the assistant pane; optional scheduled DM via SAHAAY_DIGEST_USERS env.
- Made naming a channel optional for narrate; robust fallback when RTS returns nothing.

## Blockers needing Hiren
- Send the RTS access request to Slack (draft provided) — parallel track, non-blocking.
- Test "catch me up" in the assistant pane.

## Next
- Live-test the agent loop in the pane (compound command), then Phase B/C persistence.

## PLAN.md Phase A — DONE ✅ (the agent core / "100x")
- Built `src/agent/`: tool registry (11 tools wrapping existing code), Gemini
  function-calling loop with live status narration, system prompt with prefs/time.
- Every assistant message now routes through the agent loop (ping smoke test kept).
- Minimal scheduler (`lib/scheduler.ts`) + memory (`lib/memory.ts`) added so the
  compound demo works now; Phases B/C add JSON persistence + deeper injection.
- **KEY FIX:** agent loop runs on `gemini-2.5-flash` (env GEMINI_AGENT_MODEL).
  Gemini 3.x rejects multi-turn tool calls without a thought_signature that SDK
  v0.8.0 doesn't surface; 2.5-flash does robust tool-calling without it. 3.5-flash
  still used for vision/audio/text single-shots.
- VERIFIED via script: "What did the team decide about pricing? Explain it simply
  and remind me in 2 minutes" → chained search_messages → simplify_text →
  schedule_reminder with live status updates and a grounded answer. ✅

## PLAN.md Phase B — DONE ✅ (persistent autonomous actions)
- New `lib/store.ts`: single JSON-file store (`data/state.json`, gitignored) for
  reminders now and per-user prefs in Phase C. load-once + save-on-change.
- `lib/scheduler.ts` refactored to persist via the store (public API unchanged, so
  the agent's schedule_reminder tool is untouched). Reminders survive restarts;
  anything due while the app was down fires on the next tick after boot.
- VERIFIED cross-process: wrote a reminder in one process, a fresh process loaded
  it back from disk. ✅ DoD met (reminder fires + now durable).

## PLAN.md Phase C — DONE ✅ (memory & personal accessibility profiles)
- `lib/memory.ts` now persists prefs via the store (`data/state.json`). Added
  `styleInstruction()` (imperative output-shaping) alongside `describePrefs()`.
- Prefs injected into: agent system prompt (name/language/verbosity/format), the
  digest (buildDigest(client, userId) → styleHint), and the per-user digest hour
  (each SAHAAY_DIGEST_USERS entry fires at their own digestHour, else env default).
- catch_me_up tool passes ctx.userId so on-demand digests honor prefs too.
- VERIFIED: agent set name=Hiren + verbosity=brief (persisted to state.json); a
  FRESH process loaded the profile and the system prompt shaped the answer. ✅
  DoD met (remembers name, answers briefly, survives restart).

## Agent tools now supported by real persistence
remember_preference / get_preferences (Phase C) + schedule_reminder (Phase B)
are now durable. Try: "Call me Hiren, answer in Hindi, and keep it brief."

## PLAN.md Phase D — DONE ✅ (Accessibility Guardian)
- Per-channel counters added to the store: imagesDescribed, clipsTranscribed,
  threadsSimplified, listeningSeconds (durable, accumulate across judging weeks).
- Pipelines bump counters on success: altText (+image), transcribe (+clip and
  listening seconds from Slack duration_ms or a words/2.5 estimate), simplify (+thread).
- `@Sahaay report` in a channel → posts a scorecard via reportBlock():
  "N images described, M clips transcribed, K threads simplified, ~X minutes of
  listening time returned to the team." Encouraging message when counts are 0.
- VERIFIED: bumped counters accumulate and the scorecard renders with correct
  singular/plural + minutes/seconds formatting. ✅ DoD met.

## RTS keyword-mode fix (makes RTS return REAL results, no provisioning needed)
- ROOT CAUSE of empty RTS: we only ever sent question-phrased queries, which
  trigger RTS *semantic* mode → needs gated Slack AI Search → empty. RTS also has
  a *keyword* mode that works on ANY workspace with the scopes we already have.
- FIX in rtsSearch: try the query as-is; if a question returns 0, retry with a
  keyword-stripped version (isQuestion + toKeywords helpers). Keyword search needs
  no provisioning, so RTS returns real cited messages either way.
- Added one-time assistant.search.info capability log to confirm semantic status.
- Fully rules-compliant: assistant.search.context is one of the 3 required
  technologies; keyword mode is a documented first-class mode of that same API.
- Keyword extraction unit-tested (question → keywords). NEEDS ONE LIVE TEST in the
  pane (action_token only exists on live message events) to confirm real results.

## All agent/autonomy phases (A–D) complete + RTS keyword fix. Remaining: F2 deploy,
## F video/submission, optional E (agent_view). See PLAN.md execution order.

## What just happened
- Scaffolded the full project: Bolt v4 (Socket Mode) + Gemini via @google/genai + p-queue.
- All pipelines written: alt-text, transcribe, simplify, narrate. Full listener wiring (file_shared, app_mention, Assistant surface).
- `npx tsc --noEmit` passes with zero errors.
- Verified the Gemini API key WORKS and both models respond: `gemini-3.5-flash` (primary) and `gemini-3.1-flash-lite` (fallback). This was the top risk — cleared.
- App boots and exits cleanly with a clear "Missing SLACK_BOT_TOKEN" message (all modules load, no runtime/import errors).

## Blockers needing Hiren
**BLOCKED — need you to: create the Slack app from manifest.json and paste 2 tokens into .env.** Steps:
1. Go to https://api.slack.com/apps → **Create New App** → **From a manifest**.
2. Pick your developer sandbox workspace.
3. Paste the contents of `manifest.json` (repo root) → Create.
4. **Install to Workspace** → Allow. Then **OAuth & Permissions** → copy **Bot User OAuth Token** (`xoxb-...`) → put in `.env` as `SLACK_BOT_TOKEN`.
5. **Basic Information** → **App-Level Tokens** → **Generate Token and Scopes** → add scope `connections:write` → Generate → copy (`xapp-...`) → put in `.env` as `SLACK_APP_TOKEN`.
6. In Slack, create channel `#sahaay-test` and run `/invite @Sahaay`.
7. Tell me "tokens in" and I'll start the app and we'll test.

## Next
Start `npm run dev` once tokens are in; run the 3 live tests (image → alt-text, voice note → transcript, assistant "what did I miss").
