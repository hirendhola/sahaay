# RUNBOOK — Hiren's line-by-line checklist to SUBMITTED

Work top to bottom. Check each box. Ping Claude only when a step fails —
say the step number and paste the error/log.

---

## A. Finish the live agent_view test (15 min) — DO NOW

- [x] A1. App is running in Claude's shell (ask "is the app up?" if unsure)
- [x] A2. Prepare the test assets + paste the 3 seed messages from TESTING.md
  ```
  ("Test assets" section) into `#sahaay-test`
  ```
- [x] A3. Run TESTING.md sections 1–6 (ping, images, voice, simplify, report,
  ```
  compound command, context test)
  ```
- [ ] A4. Tell Claude "tests 1–6 done" (or which one failed)



## B. First impressions: icon + About (30 min)

- [x] B1. Make a 512×512 app icon: high-contrast, simple. Fastest path: ask
  ```
  Claude to generate an SVG → screenshot it square → PNG. Or Canva:
  solid deep-blue circle + white "स" or a hand/soundwave glyph.
  ```
- [x] B2. Upload: api.slack.com/apps → Sahaay → **Basic Information** →
  ```
  Display Information → App icon. Set background color `#1a1d29`.
  ```
- [x] B3. Same page: confirm the description reads well (judges see this in
  ```
  the About tab).
  ```



## C. Push the repo to GitHub (10 min)

```powershell
cd C:\sahaay
git add -A
git commit -m "agent_view live fixes + final submission kit"
gh repo create sahaay --private --source . --push
# no gh? Create empty repo at github.com/new, then:
# git remote add origin https://github.com/<you>/sahaay.git
# git push -u origin main
```

- [x] C1. Repo pushed (`.env` must NOT be in it — it's gitignored, verify on GitHub)



## D. Deploy to the always-free Google VM (1 h)

- [ ] D1. console.cloud.google.com → Compute Engine → Create instance:
  ```
  name `sahaay`, region **us-central1**, machine **e2-micro**,
  boot disk Debian 12 (defaults fine). No open ports needed (Socket Mode).
  ```
- [ ] D2. Click **SSH** (browser terminal), then run:

```bash
sudo apt-get update && sudo apt-get install -y git curl
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs
git clone https://github.com/<you>/sahaay.git && cd sahaay
npm ci
nano .env    # paste the SAME 4+ vars from your local .env
             # (GEMINI_API_KEY, SLACK_BOT_TOKEN, SLACK_APP_TOKEN,
             #  SAHAAY_SURFACE=agent, SAHAAY_DIGEST_USERS=U0BEKN0MQP9)
sudo npm i -g pm2
pm2 start npm --name sahaay -- start
pm2 save
pm2 startup   # then run the exact sudo command it prints
pm2 logs sahaay --lines 20   # must show "⚡ Sahaay is running"
```

- [ ] D3. **STOP the local app** (tell Claude — two connected copies would
  ```
  double-reply). Then `ping` Sahaay in Slack → pong comes from the VM.
  ```
- [ ] D4. Run TESTING.md section 10.



## E. Seed the sandbox for judges (30 min)

- [ ] E1. In `#sahaay-test`: seed messages already in from A2; add IMG-1..3 +
  ```
  the voice note (your test run already did this — tidy if messy)
  ```
- [ ] E2. Pick 2 more channels (e.g. `#general`, `#campaign-nto`): invite
  ```
  `@Sahaay` (`/invite @Sahaay`), post 4–5 realistic messages + 1 image each
  ```
- [ ] E3. `@Sahaay report` in `#sahaay-test` so a fresh scorecard is visible



## F. Judge access (15 min) — DISQUALIFIER IF SKIPPED

- [ ] F1. Click your **organization name** (top-left, one level ABOVE the
  ```
  workspace) → Tools & settings → **Organization settings**
  ```
- [ ] F2. People → Members → deactivate the placeholder/demo users
  ```
  (sandbox caps at 8 users — this frees the slots)
  ```
- [ ] F3. Invite `slackhack@salesforce.com` and `testing@devpost.com` as
  ```
  **Member** (NOT Guest)
  ```
- [ ] F4. Verify both appear in the member list. Screenshot it.



## G. Architecture diagram (20 min)

- [ ] G1. Ask Claude: "generate the architecture diagram" → you'll get a
  ```
  rendered page → screenshot/export as PNG (min ~1600px wide)
  ```
- [ ] G2. Keep it as `diagram.png` — it goes in Devpost's FILE UPLOAD field,
  ```
  not the image carousel
  ```



## H. Record the video (2–3 h, the highest-stakes step)

- [ ] H1. Read SUBMISSION.md §2 script out loud twice
- [ ] H2. Set `SAHAAY_DIGEST_ONSTART=1` on the VM (`nano .env`,
  ```
  `pm2 restart sahaay`) right before the digest beat so the proactive DM
  arrives on cue; remove after
  ```
- [ ] H3. Install NVDA (nvaccess.org) for the 5-second cold open; screen-record
  ```
  with OBS or Win+G at 1080p; hide personal notifications
  ```
- [ ] H4. Record beat-by-beat (it's fine to record 7 clips and cut them
  ```
  together — CapCut/Clipchamp)
  ```
- [ ] H5. Total ≤ 3:00. Export 1080p
- [ ] H6. Upload to YouTube as **Public** (not unlisted). Title: "Sahaay —
  ```
  Slack, usable by everyone | Slack Agent Builder Challenge"
  ```
- [ ] H7. Open the link in an **incognito window** — it must play logged-out



## I. Devpost submission (45 min) — TONIGHT

- [ ] I1. slackhack.devpost.com → Enter a Submission
- [ ] I2. Track: **Slack Agent for Good**
- [ ] I3. Paste from SUBMISSION.md §3 — then REWRITE the first paragraph
  ```
  lightly in your own words (judges flag AI boilerplate; your voice wins)
  ```
- [ ] I4. Impact field: the "Impact" section
- [ ] I5. Video URL + diagram file + sandbox URL
  ```
  (`https://slackagentbuilder5820.slack.com` — check exact URL)
  ```
- [ ] I6. Note in testing instructions: "DM the Sahaay agent 'Catch me up on
  ```
  everything', post any image in #sahaay-test, try '@Sahaay report'"
  ```
- [ ] I7. **SUBMIT** (you can keep editing until the deadline)
- [ ] I8. Tell Claude "submitted" → final 24h checklist begins (video still
  ```
  public, VM still up, judges still members)
  ```

---

**Cut lines if time runs out tonight:** H4 gets one take instead of perfect
takes; E2 shrinks to one extra channel. NEVER cut F (judge access), H7
(public video check), or I7 (submit).