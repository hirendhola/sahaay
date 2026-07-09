# Sahaay — End-to-End Test Protocol (pre-submission)

Run this full pass **twice**: once locally before deploying, once against the
deployed instance (Phase F2) the day before submitting. Every item has a
pass/fail box — a submission with any ❌ in sections 1–6 is not ready.

Total time: ~30 minutes. You need: the sandbox open in Slack, a chart/screenshot
image, one voice note (record in Slack: `+` → Record audio clip), and a channel
`#sahaay-test` with `@Sahaay` invited (`/invite @Sahaay`).

---

## 0. Preflight (terminal)

```powershell
cd C:\sahaay
npm run typecheck          # must print nothing (exit 0)
npm run dev                # must log a Socket Mode "connected" line, no errors
```

Leave `npm run dev` running in this terminal for everything below. Watch its
logs — `[agent] tool=... ms=...` lines are your evidence the loop is working
(and demo-video b-roll).

- [ ] Typecheck clean
- [ ] App connects via Socket Mode without errors
- [ ] `data/state.json` exists (created on first write; fine if missing until test 5)

## 1. Smoke test

In the Sahaay assistant pane (Slack top bar → Sahaay, or DM):

- Type `ping` → **`pong ✅` within ~2 s**
- [ ] Pass

## 2. Alt-text pipeline (the money shot — test with 3 different images)

In `#sahaay-test`, post: (a) a chart screenshot, (b) a photo, (c) a UI screenshot.

For each, verify:
- 👀 reaction appears within ~2 s, then a **threaded** reply
  "Image description: …" within **15 s**, then ✅ replaces the flow.
- Description leads with the image type, includes visible text/numbers,
  no "This image shows" preamble.
- Post the **same image again** → it is processed once (dedup works, exactly
  one reply per post event).
- [ ] Chart  [ ] Photo  [ ] Screenshot  [ ] No duplicate replies

## 3. Transcription pipeline

Post a Slack voice note in `#sahaay-test` (say something specific, e.g.
"the solar meeting moved to five pm, bring the pricing sheet").

- 👀 → threaded "Transcript: …" + "Summary: …" → ✅, transcript is verbatim.
- [ ] Pass
- Also post a short video clip (mp4) if you have one: [ ] transcribed

## 4. Simplify + Guardian report (channel presence)

- On a long thread (10+ messages — seed one if needed), reply
  `@Sahaay simplify` → plain-language digest in-thread with decisions/actions.
- In the channel, post `@Sahaay report` → scorecard with real counts
  ("N images described, M clips transcribed, … minutes returned"). Counts must
  reflect what you just did in tests 2–3.
- [ ] Simplify  [ ] Report counts correct

## 5. THE COMPOUND AGENT COMMAND (the demo centerpiece)

In the assistant pane:

> What did the team decide about pricing? Explain it simply and remind me in 2 minutes.

Verify **all four**:
- Live status updates cycle in the pane ("is searching messages…", etc.).
- Terminal shows chained `[agent] tool=search_messages` → `simplify_text` →
  `schedule_reminder` lines.
- Final answer is grounded in real messages (seed a pricing message in
  `#sahaay-test` first if the sandbox doesn't have one).
- **~2 minutes later a DM arrives** with the reminder.
- [ ] Status updates  [ ] Tool chain in logs  [ ] Grounded answer  [ ] Reminder DM fired

## 6. Persistence across restart (judges WILL restart-poke)

1. In the pane: `Call me Hiren, keep answers brief.` → confirm it acknowledges.
2. Ask: `remind me in 3 minutes to stretch` → confirm scheduled.
3. **Kill the app (Ctrl+C), restart `npm run dev` within a minute.**
4. Ask any question → answer uses the name "Hiren" and is visibly brief.
5. The stretch reminder still fires at the right time (survived restart).
- [ ] Prefs survive  [ ] Reminder survives

## 7. Catch-up / digest

- Pane: `Catch me up on everything.` → cross-channel digest that mentions what
  was **inside** the images/clips from tests 2–3 (not just "an image was posted").
- Optional scheduled digest: set `SAHAAY_DIGEST_ONSTART=1` in `.env`, restart →
  a digest DM arrives ~8 s after boot (this is also how you film the proactive
  beat). Remove the var afterwards.
- [ ] On-demand digest is media-aware  [ ] On-start digest fires

## 8. RTS live verification (required-technology evidence)

Ask an open-ended question in the pane (e.g. `what has the team been discussing?`)
and check the terminal for the `assistant.search.context` log lines:
- The one-time `assistant.search.info` capability log printed at first use.
- Keyword-mode retry returns **> 0 results** (this is the one thing PROGRESS.md
  flags as never live-tested — do it first, today).
- [ ] RTS returns real cited results in keyword mode

## 9. Failure paths (graceful degradation)

- Post a >20 MB file → polite "too large" thread reply, no crash.
- Post an unsupported file (`.zip`) → silently ignored or polite skip, no crash.
- Ask about an empty/nonexistent channel → graceful "nothing found" answer.
- ⚠️ reaction path: temporarily set `GEMINI_API_KEY` to garbage, post an image →
  ⚠️ + apology in thread, app stays up. **Restore the key after.**
- [ ] Large file  [ ] Unknown type  [ ] Empty channel  [ ] ⚠️ path, no crash

## 10. Deployed-instance checks (after Phase F2)

- Stop the local app entirely. Repeat tests 1, 2, 5 against the deployed host.
- Leave it 24 h → repeat test 1 (proves reconnect/uptime).
- Restart the dyno/service from the host dashboard → test 6 persistence note:
  if the host has an ephemeral disk, state resets on redeploy — acceptable,
  but confirm the app boots clean with no `state.json`.
- [ ] Works with laptop off  [ ] Up after 24 h  [ ] Clean boot without state file

## 11. Submission mechanics (not code, still pass/fail)

- [ ] `slackhack@salesforce.com` and `testing@devpost.com` show as **Members**
      in the workspace member list (org-level placeholder users deactivated first)
- [ ] Sandbox seeded: 2–3 channels with realistic messages, images, a voice note,
      a long thread; bot invited to all of them
- [ ] Video is public — plays in an **incognito** window, uploaded ≥24 h early
- [ ] Architecture diagram exported as an image and uploaded in the Devpost
      **file-upload field** (not the carousel)
- [ ] Devpost form: track = Agent for Good, impact paragraph, sandbox URL,
      first paragraph answers what/who/why
- [ ] Submitted by **July 11** (deadline July 13, 5:00 PM PT = July 14, 5:30 AM IST)
