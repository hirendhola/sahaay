# Sahaay — Submission Kit

Everything you need to submit to the Slack Agent Builder Challenge (**Agent for Good** track). Copy-paste sections directly into Devpost.

---

## 1. Tagline (one line)

**Sahaay makes any Slack workspace usable for blind, low-vision, and deaf employees — auto-describing every image, transcribing every voice note, and delivering an accessible daily catch-up.**

---

## 2. The 3-minute demo video — shot-by-shot script

Keep it real, calm, and human. Record in a clean sandbox with a few seeded messages, images, and one voice note. Narrate in first person as "an employee who is blind/low-vision."

**[0:00–0:20] — The problem (hook)**
- On screen: a normal Slack channel with an image posted, a voice note, and a long thread.
- VO: "Every day, 1.3 billion people with disabilities hit walls at work. In Slack, an image with no description is invisible to a screen reader. A voice note is silence to someone who's deaf. A 40-message thread is exhausting. Meet Sahaay — an agent that fixes all of that, automatically."

**[0:20–0:50] — Auto alt-text (the money shot)**
- Action: drag a chart screenshot into #sahaay-test.
- On screen: Sahaay reacts 👀 → within seconds posts a threaded reply: "Image description: Scatter chart comparing AI training cost and compute… Key trend: cost rises from ~$1,000 to ~$191M…" → ✅.
- VO: "The moment someone posts an image, Sahaay describes it for a screen reader — structured, with the actual numbers — no one has to remember to add alt-text."

**[0:50–1:15] — Transcription**
- Action: post a voice note ("Hey, are we ready for the solar meeting at 5?").
- On screen: threaded "Transcript: …" + "Summary: …".
- VO: "Voice notes and huddle clips get a verbatim transcript and a one-line summary — so deaf and hard-of-hearing teammates never miss what was said."

**[1:15–1:45] — Simplify**
- Action: on a dense thread, type "@Sahaay simplify".
- On screen: plain-language digest with bullets, decisions, action items.
- VO: "Any long thread becomes plain language on request — for cognitive accessibility, and for anyone who's just slammed."

**[1:45–2:25] — The proactive accessible digest (the differentiator)**
- Action: DON'T type anything. Show a DM from Sahaay arriving on its own.
- On screen: "Your Sahaay catch-up — 7 messages across 1 channel, including 3 images and 1 clip. • A scatter chart showing AI training costs rising to $191M… • A voice note asking if you're ready for the 5pm solar meeting… Decisions: … Action items: …"
- VO: "And every morning, without being asked, Sahaay DMs an accessible briefing — and it already knows what was *inside* the images and the audio, because it described them. The whole workspace, catch-up in one place, fully accessible."

**[2:25–2:45] — Ask it anything (narrate)**
- Action: in the assistant pane, ask "What did the team decide about pricing?"
- On screen: grounded answer built from real messages.
- VO: "Ask what you missed in plain English — grounded in real Slack messages, using Slack's agent surface and the Real-Time Search API."

**[2:45–3:00] — Close**
- On screen: the Sahaay logo / the four features listed.
- VO: "Sahaay. Accessibility isn't a feature we added. It's the whole point. Slack, usable by everyone."

> Filming tips: set `SAHAAY_DIGEST_ONSTART=1` to make the proactive DM fire ~8s after you start the app, so you can capture it on cue. Use a screen reader (NVDA/VoiceOver) audibly for 5 seconds somewhere — it viscerally sells the impact.

---

## 3. Devpost written submission

### Inspiration
Slack is where work actually happens — but it assumes you can see the images, hear the audio, and power through long threads. For blind, low-vision, and deaf employees, that means being quietly locked out of everyday collaboration. Alt-text is almost never added by hand. Voice notes have no transcripts. We wanted an agent that closes those gaps for the *entire* workspace, automatically, with zero effort from the people who need it most.

### What it does
Sahaay is an accessibility agent that runs quietly in the background of any Slack workspace:
1. **Auto alt-text** — every image posted in a channel gets an AI-generated, screen-reader-optimized description posted in-thread within seconds (structured: overview, key trend, data points).
2. **Auto transcription** — every voice note, huddle clip, or uploaded audio/video gets a verbatim transcript and a one-line summary in-thread.
3. **Proactive accessible digest** — once a day (or on demand), Sahaay DMs a screen-reader-friendly catch-up across all channels — and because it already described the images and transcribed the audio, the digest tells you *what those images and clips contained*, not just that they exist.
4. **Narrate** — ask "What did I miss in #channel?" or "What did the team decide about pricing?" in Slack's agent/assistant surface and get a grounded narrative built from real messages.
5. **Simplify** — mention `@Sahaay simplify` on any thread for a plain-language digest (decisions + action items).

### How we built it
- **Slack:** `@slack/bolt` v4 over **Socket Mode** (no public URL), on Slack's **agent/assistant surface** (`assistant_thread_started`, suggested prompts, thinking status).
- **Slack AI capabilities + Real-Time Search API:** narration uses Slack's **`assistant.search.context`** (RTS) for semantic, cited grounding, with a `conversations.history` aggregation fallback so it works everywhere.
- **AI:** a single Gemini model handles vision (alt-text), audio (transcription), and text (summaries, narration, digest) via `@google/genai`.
- **Reliability:** an in-process `p-queue`, file-event de-duplication, per-file reaction status (👀 → ✅ / ⚠️), 20MB guards, and 30s timeouts — every failure degrades gracefully.
- **Accessibility-first output:** Block Kit with short sentences, real bullets, meaningful labels, and a Slack-mrkdwn sanitizer so nothing renders as raw markdown.

### Which required technology we use
**Slack AI capabilities** (the agent/assistant surface) and the **Real-Time Search API** (`assistant.search.context`). The RTS call is wired and made on every open-ended question; on sandboxes where Slack AI Search isn't yet provisioned, Sahaay falls back to `conversations.history` so the experience never breaks.

### Challenges we ran into
- Slack serves an HTML login page for file downloads unless you send the bot token as a Bearer header — every file fetch has to be authenticated.
- `file_shared` and `message` file-share events overlap and can fire multiple times; we de-duplicate on file ID.
- Channel mentions arrive as `<#ID|name>`, not `#name` — we parse the ID directly, and made naming a channel optional entirely.
- RTS returns `ok:true` with zero results until Slack AI Search is provisioned on the workspace; we designed a graceful fallback around it.

### Accomplishments we're proud of
The accessibility loop *closes*: alt-text and transcription don't just help in the moment — they feed the proactive digest, so a blind or deaf employee gets one accessible briefing that already contains the meaning of every image and every voice note in their channels.

### What's next
Multi-language descriptions, per-user reading-level preferences, huddle live-captioning, and publishing to the Slack Marketplace.

---

## 4. Impact statement (Agent for Good)

Over 1.3 billion people live with a significant disability, and workplace chat is where teams coordinate in real time. Images without alt-text, audio without transcripts, and dense threads without summaries exclude blind, low-vision, deaf, and neurodivergent employees from that coordination every single day. Sahaay removes those barriers automatically, for the whole workspace, requiring nothing from the people it helps — turning Slack from a partially-accessible tool into one that works for everyone. Accessibility here isn't a setting; it's the product.

---

## 5. Submission checklist (Devpost)

**Deadline: July 13, 5:00 PM PT = July 14, 5:30 AM IST. No edits after. Submit the night of July 12–13 IST to be safe.**

### Critical infrastructure (do FIRST, not last)
- [ ] **DEPLOY SAHAAY TO AN ALWAYS-ON HOST.** Judging runs July 14–Aug 6; judges
      test the live sandbox. Socket Mode = no public URL needed, just an always-on
      Node process (Railway / Render / Fly.io free tier). Laptop-off = dead project.
- [ ] Verify judge accounts in the sandbox: `slackhack` and `testingdevpost` users
      already exist (pre-loaded by the template) — confirm their emails are
      `slackhack@salesforce.com` and `testing@devpost.com`, role **Member**, active.
      If not, invite those emails; if invites fail, the 8-user cap is full →
      Manage Organization → People → deactivate placeholder users at the ORG level.
- [ ] Confirm sandbox was provisioned via the Slack Developer Program (event code
      SABC-7X2K-M9PL-4QFN). If unsure, ask in #slack-agent-builder-challenge.
- [ ] Seed the sandbox with realistic content in 2–3 channels (text + images +
      voice notes) and invite Sahaay to them — judges will poke around live.
- [ ] Verify everything works logged in AS a different user (judge's-eye view).

### Devpost form
- [ ] Track: **Slack Agent for Good** (one track only; locked at submission)
- [ ] Text description (use §3 above)
- [ ] Agent-for-Good impact statement in the form (use §4 above)
- [ ] Demo video: <3 minutes, uploaded **publicly to YouTube**, link on the form.
      No copyrighted music. Judges may stop at 3:00 — strongest material first.
- [ ] Architecture diagram (README.md mermaid — export as image via mermaid.live)
- [ ] Sandbox URL (https://<workspace>.slack.com)
- [ ] Save a DRAFT on Devpost early; iterate there. Sponsor's clock is official.

### Day-before dry run (July 12)
- [ ] Fresh judge simulation: open sandbox as second user → post image → alt-text
      arrives; voice note → transcript; assistant pane → narrate + catch-up; 
      @Sahaay simplify works.
- [ ] Deployed instance has been up for 24h+ without crashing.
- [ ] Video link plays in an incognito browser (actually public).
