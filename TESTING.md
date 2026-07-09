# Sahaay — End-to-End Test Protocol (agent_view edition)

Run this full pass **twice**: once locally, once against the deployed VM the
day before submitting. Check every box; ping Claude ONLY on a ❌ (say which
test number failed and paste the terminal lines around it).

## Test assets — prepare these FIRST (10 min, do it once)


| Asset        | Exactly what                                                                                                                                                                                               |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| IMG-1        | A **chart** screenshot (any revenue/line chart from Google Images)                                                                                                                                         |
| IMG-2        | A **photo** (any team/office photo)                                                                                                                                                                        |
| IMG-3        | A **UI screenshot** (screenshot any app settings page)                                                                                                                                                     |
| BIG-1        | Any file **> 20 MB** (a video works)                                                                                                                                                                       |
| ZIP-1        | Any small `.zip` file                                                                                                                                                                                      |
| VOICE script | Record in Slack (`+` → Record audio clip) saying EXACTLY: *"Hey team, quick update — the solar meeting moved to five PM. Please review the pricing deck before it, and submit expense reports by Friday."* |




### Seed messages — paste these into `#sahaay-test` (they make every later test deterministic)

1. `Team update: we're locking pricing at $29/mo for Pro and $99/mo for Business. Annual pays for 10 months.`
2. `The solar demo meeting is today at 5:00 PM — deck review 30 minutes before.`
3. `QA is 80% complete, two blockers left on the payment flow. Launch moves to March 14 unless someone objects.`

And a **long thread**: reply 8+ times under seed message 3 with short
back-and-forth (e.g. "which blockers?", "card decline retry + webhook timeout",
"who owns webhook?", "Priya does", "can we ship without retry?", "no, compliance",
"ok pushing to the 14th", "agreed"). This is the simplify target.

---



## 0. Preflight (terminal)

```powershell
cd C:\sahaay
npm run typecheck     # exit clean, no output
npm run dev           # must log: "[sahaay] surface: agent_view" + "⚡ Sahaay is running"
```

`.env` must have `SAHAAY_SURFACE=agent`. Leave `npm run dev` running; the
`[agent] tool=...` log lines are your evidence and demo b-roll.

- [x] Typecheck clean
- [x] Boots with `surface: agent_view` and connects



## 1. Agent surface basics

Open **Agents & apps → Sahaay** (close and reopen the conversation fully).

- [x] AGENT badge next to the name; Messages + About tabs
- [ ] Suggested prompts visible at the TOP of the Messages tab on a fresh open
  ```
  (terminal: `[agentSurface] suggested prompts set`)
  ```
- [x] Type `ping` → `pong ✅` arrives **flat in the DM** (not hidden in a thread), <2 s



## 2. Alt-text (post in `#sahaay-test`)

Post IMG-1, IMG-2, IMG-3 one at a time. For EACH:

- [x] 👀 within ~2 s → threaded "Image description:" reply within 15 s → ✅
- [x] Description leads with the type (chart/photo/screenshot), includes
  ```
  visible text/numbers, no "This image shows" preamble
  ```
- [x] Post IMG-1 **again** → processed exactly once (dedup)



## 3. Transcription

Post the VOICE note (script above) in `#sahaay-test`.

- [x] 👀 → threaded "Transcript:" (verbatim — check "solar", "five PM",
  ```
  "expense reports") + "Summary:" one-liner → ✅
  ```



## 4. Simplify + Guardian

- [x] On the long seeded thread: reply `@Sahaay simplify` → plain-language
  ```
  digest in-thread with decisions + action items
  ```
- [x] In the channel: `@Sahaay report` → scorecard whose counts match what you
  ```
  just did (3–4 images, 1 clip, 1 thread)
  ```



## 5. THE COMPOUND COMMAND (in the Sahaay DM)

Type: `What did the team decide about pricing? Explain it simply and remind me in 2 minutes.`

- [x] Status indicator cycles ("is searching messages…" etc.)
- [x] Terminal shows chained `[agent] tool=search_messages` → `simplify_text`
  ```
  → `schedule_reminder`
  ```
- [x] Answer quotes the real $29/$99 seed message, flat in the DM
- [x] ~2 min later: reminder DM arrives



## 6. Context awareness (the agent_view bonus)

Open `#sahaay-test` (click into it), then WITHOUT naming a channel go to the
Sahaay DM and ask: `catch me up on this channel`.

- [x] Answer is scoped to #sahaay-test (the app_context_changed hint worked)



## 7. Persistence across restart

1. DM: `Call me Hiren, keep answers brief.` → acknowledged
2. DM: `remind me in 3 minutes to stretch` → scheduled
3. **Ctrl+C the app, restart** `npm run dev` (within ~1 min)

- [x] Next answer uses "Hiren" and is visibly brief
- [x] The stretch reminder still fires on time
- [x] `data/state.json` contains the profile + counters



## 8. RTS live verification (required-tech evidence)

DM a question that forces a SEARCH (not a digest — "catch me up"/"discussing
lately" routes to the catch_me_up tool, which never calls RTS):
`Search for what the team said about the payment flow blockers.`

- [x] Terminal shows `[RTS] query=... results=N` with **N > 0**
  ```
  (keyword mode) — screenshot these lines for the submission
  ```
- [x] If 0 results + fallback fired, ping Claude with the log lines



## 9. Failure paths (nothing may crash)

- [x] BIG-1 (>20 MB) → polite "too large" thread reply
- [x] ZIP-1 → ignored quietly (log: "ignoring unsupported type")
- [x] DM about a nonexistent channel: `what happened in #does-not-exist?` →
  ```
  graceful answer, no crash
  ```
- [x] Set `GEMINI_API_KEY=broken` in .env, restart, post IMG-2 → ⚠️ reaction +
  ```
  apology in thread, app stays up. **RESTORE THE KEY, restart.**
  ```



## 10. Deployed instance (repeat after VM deploy)

- [ ] Stop the local app completely; repeat tests 1, 2, 5 against the VM
- [ ] `pm2 restart sahaay` on the VM → test 7 persistence still works
- [ ] 24 h later: `ping` still answers (uptime + reconnect proven)



## 11. Judge simulation (final gate before submitting)

Sign out / use a second browser profile as another sandbox member:

- [ ] Open Sahaay fresh: prompts show, About tab reads well, icon is real
- [ ] Post an image in a seeded channel → alt-text arrives
- [ ] Ask the compound command → works for a non-Hiren user too