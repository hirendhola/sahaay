# Sahaay — Submission Kit (final)

Track: **Slack Agent for Good**. Deadline: **July 13, 5:00 PM PT = July 14, 5:30 AM IST**.
Copy-paste sections directly into Devpost. The video script is timed for 2:55.

---

## 1. Tagline

**Sahaay (Hindi: "support") — the agent that makes an entire Slack workspace usable if you can't see the images, can't hear the audio, or can't fight through the threads.**

---

## 2. THE VIDEO SCRIPT — 2:55, word-for-word

Rules while recording: narrate calmly, slightly slower than feels natural. Every
on-screen action must already be rehearsed once. Total VO is ~350 words = no
rushing. AI voiceover is allowed by the organizers if you prefer.

### [0:00–0:15] COLD OPEN — the sound of exclusion

**Screen:** black for 1 second, then a real Slack channel while NVDA (screen
reader) reads it aloud: *"Image. image dot P-N-G. Audio clip. Thread — forty
messages."* Let it be uncomfortable for 4 seconds.

**VO:**
> "If you're blind, this is what your team's Slack sounds like. An image. A
> file name. Silence. Millions of professionals spend their whole workday
> inside this."

### [0:15–0:35] AUTO ALT-TEXT — the money shot

**Screen:** teammate drags a revenue chart into #sahaay-test → 👀 appears →
threaded reply with the actual description and numbers → ✅.

**VO:**
> "Meet Sahaay — it's Hindi for 'support.' The moment anyone posts an image,
> Sahaay describes it: the chart, the trend, the real numbers — before the
> screen reader even reaches the message. Nobody remembered to write alt-text.
> Nobody had to."

### [0:35–0:50] TRANSCRIPTION

**Screen:** a voice note posted → transcript + one-line summary appear in-thread.

**VO:**
> "If you're deaf, a voice note is a sealed envelope. Sahaay opens it in
> seconds — a verbatim transcript and a summary. And now it's searchable.
> For everyone."

### [0:50–1:35] THE COMPOUND COMMAND — the reason we win

**Screen:** the Sahaay agent DM (AGENT badge visible). Type:
*"What did the team decide about pricing? Explain it simply, and remind me 30
minutes before the solar meeting."*
Show the live statuses cycling — *is searching messages… is simplifying… is
scheduling…* — then the grounded answer. Flash the terminal for 2 seconds:
`[agent] tool=search_messages … tool=simplify_text … tool=schedule_reminder`.

**VO:**
> "But Sahaay is not a chatbot. It's an agent. One sentence — and it searches
> the workspace with Slack's Real-Time Search API, reads the thread, rewrites
> the decision in plain language, and schedules a future action. Watch it
> narrate its own work, live. That reminder survives restarts — it's durable.
> For a blind user, this is the entire workspace, operated by one dictated
> sentence. Hands-free. Eyes-free."

### [1:35–2:05] THE PROACTIVE DIGEST

**Screen:** don't type anything. A DM from Sahaay arrives on its own: the
morning catch-up, including what was *inside* the images and clips.

**VO:**
> "Every morning, unprompted, Sahaay briefs you: what happened, what was
> decided, what needs you. And because it already described every image and
> transcribed every clip, the briefing tells you what was inside them.
> Catching up used to require a sighted colleague. Now it takes ten seconds."

### [2:05–2:30] MEMORY — the personal accessibility profile

**Screen:** type *"Call me Hiren. Answer in Hindi. Keep it brief."* → next
answer is short, in Hindi, addressed by name. Caption: "persists across restarts."

**VO:**
> "Accessibility is not one-size-fits-all. Sahaay keeps a personal
> accessibility profile for every user — your language, your verbosity, your
> format — remembered permanently, applied everywhere."

### [2:30–2:50] PROOF + ARCHITECTURE

**Screen:** `@Sahaay report` → the scorecard. Then the architecture diagram
for 3 seconds.

**VO:**
> "And it proves its impact: images described, clips transcribed, minutes of
> listening returned to the team — per channel, on demand. Under the hood:
> Slack's newest agent surface, the Real-Time Search API, one multimodal
> model, twelve tools, one agent loop."

### [2:50–2:55] CLOSE

**Screen:** Sahaay icon + one line: "Slack, usable by everyone."

**VO:**
> "The European Accessibility Act now makes workplace accessibility the law.
> Sahaay makes it the default. Slack — usable by everyone."

---

## 3. DEVPOST TEXT DESCRIPTION

### First paragraph (the 5-minute-judge paragraph)

Sahaay is an autonomous accessibility agent that makes an entire Slack
workspace usable for blind, low-vision, deaf, and hard-of-hearing employees —
automatically. It describes every image the moment it's posted, transcribes
every voice note and clip, briefs you each morning on what you missed
(including what was *inside* the media), simplifies any thread into plain
language, and executes compound commands like "find the pricing decision,
explain it simply, and remind me before the meeting" — searching, reasoning,
and scheduling on its own, narrating each step. It exists because work now
happens in Slack, and for the hundreds of millions of working-age people with
vision or hearing disabilities, an image without alt-text or a voice note
without a transcript is a locked door on the workplace itself.

### What it does

1. **Auto alt-text** — every image posted in any channel gets a structured,
   screen-reader-optimized description in-thread within seconds (image type,
   visible text, data trends with real numbers). Zero effort from the poster.
2. **Auto transcription** — every voice note, huddle clip, or uploaded
   audio/video gets a verbatim transcript plus a one-line summary in-thread.
3. **An agent, not a chatbot** — on Slack's newest agent surface, one message
   can chain search → read → simplify → schedule. Sahaay runs a Gemini
   function-calling loop over 12 tools and narrates its actions live via the
   status indicator.
4. **Proactive daily briefing** — an unprompted morning DM: messages,
   decisions, action items, and the contents of the images and audio it
   already processed.
5. **Personal accessibility profiles** — "answer in Hindi, keep it brief"
   becomes a durable per-user profile applied to every answer, digest, and
   description. Survives restarts (JSON persistence).
6. **Durable autonomous actions** — reminders scheduled by the agent fire on
   time even if the app restarted in between.
7. **Accessibility Guardian** — `@Sahaay report` posts a per-channel impact
   scorecard: images described, clips transcribed, minutes of listening time
   returned to the team.

### The impact (Agent for Good)

- **Who:** ~43 million blind and 466 million deaf/hard-of-hearing people
  worldwide, most of working age — plus everyone with low vision, cognitive
  load, or simply too many threads. Remote work moved the office into Slack;
  Sahaay makes that office wheelchair-ramped by default.
- **Why now:** the European Accessibility Act's enforcement began June 2025,
  and ADA/Section 508 already apply — organizations are legally required to
  make digital workplaces accessible. Manual alt-text discipline does not
  scale; an agent does.
- **The curb-cut effect:** transcripts make audio searchable for everyone;
  digests and simplification help every overloaded teammate. Accessibility
  built for some improves the workspace for all — which is exactly how impact
  extends beyond the target community.
- **Measured, not claimed:** the Guardian scorecard reports real counts per
  channel, so a team can see the accessibility debt being paid down.

### Required technologies (load-bearing, not bolted on)

- **Slack AI capabilities — the agent surface (`agent_view`):** Sahaay runs on
  Slack's newest Agent messaging experience (AGENT badge, suggested prompts,
  live status, `app_context_changed` awareness of what the user is viewing —
  message the agent while a channel is open and it scopes answers to it).
- **Real-Time Search API (`assistant.search.context`):** every open-ended
  question hits RTS first (semantic mode where provisioned, keyword mode
  everywhere), with a `conversations.history` aggregation fallback so the
  experience never breaks. Search results ground every narration — remove RTS
  and Sahaay's answers stop being verifiable.

### How we built it

`@slack/bolt` v4 over Socket Mode; a Gemini function-calling agent loop
(`src/agent/`) over 12 tools that wrap Slack Web API primitives and our media
pipelines; one multimodal Gemini model for vision, audio, and text; `p-queue`
for media concurrency; file-event dedup; per-file reaction status (👀→✅/⚠️);
20 MB guards and 30 s timeouts; a single JSON file for durable state
(reminders, profiles, counters); Block Kit everywhere with a mrkdwn sanitizer
so output is genuinely screen-reader-friendly — short sentences, real
bullets, no emoji walls.

### Challenges

- Slack file downloads silently return an HTML login page without a
  bearer-token header; every fetch is authenticated.
- `file_shared` fires multiple times and overlaps `message` file_share
  subtypes — we dedup on file ID.
- Migrated to the brand-new `agent_view` surface (released June 30, 2026) —
  irreversible manifest toggle, new event model (`app_home_opened`,
  `app_context_changed`), and flat-DM reply semantics we discovered live.
- Gemini 3.x rejects resubmitted function calls without thought signatures the
  SDK doesn't yet surface — the agent loop pins a model that does robust
  multi-turn tool-calling; single-shot vision/audio stay on the newest model.
- RTS semantic mode is gated on Slack AI Search provisioning; we discovered
  the documented keyword mode works everywhere and made the query router try
  both.

### What's next

Team-level accessibility analytics, more profile dimensions (dyslexia-friendly
formatting, reduced-motion), DM-in-any-language pairs, and a Marketplace
listing so any workspace can install accessibility as a default.

---

## 4. SUBMISSION FORM CHECKLIST (Devpost fields)

- [ ] Track: **Slack Agent for Good**
- [ ] Impact description: paste "The impact" section above
- [ ] Video URL: YouTube, **public**, verified in incognito
- [ ] Architecture diagram: uploaded via the **file upload field**
- [ ] Sandbox URL: `https://<your-sandbox>.slack.com`
- [ ] Judges invited as **Members**: slackhack@salesforce.com, testing@devpost.com
- [ ] Text description: sections above, first paragraph first
- [ ] Project name: **Sahaay** (mention it means "support" in Hindi)
