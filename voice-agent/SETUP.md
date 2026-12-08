# Running it on your laptop

There are two ways to run it. Pick one:

- **Option A: Docker.** Easiest if you already have Docker Desktop. Nothing else to install.
- **Option B: Node.js.** Easiest if you don't have Docker. One small install.

Both end the same way: open **http://localhost:3000** in **Chrome** and start a call.

---

## Step 0: Get your Deepgram API key (both options)

1. Sign in at https://console.deepgram.com
2. Go to **API Keys** → **Create a New API Key** (the "Member" role is enough). Copy the key.
3. In the project folder, make a copy of `.env.example` named `.env`, open it, and paste the key:

   ```
   DEEPGRAM_API_KEY=your_key_here
   ```

   - **Mac / Linux:** `cp .env.example .env`
   - **Windows (PowerShell):** `Copy-Item .env.example .env`
   - Or copy and rename the file in Finder / Explorer. On Windows, make sure it doesn't end up as `.env.txt`
     (turn on *View → File name extensions* to check).

Keep `.env` private. It's your key and is excluded from git.

---

## Option A: Docker

**Install:** Docker Desktop, from https://www.docker.com/products/docker-desktop/. Start it and wait
until it says it's running.

**Run** (in a terminal, inside the unzipped folder):

```bash
docker compose up --build
```

The first build takes a minute. When you see
`Lead triage voice agent running: open http://localhost:3000 in Chrome`, open that address.

| To… | Run |
|---|---|
| Stop | `Ctrl + C`, or `docker compose down` |
| Run in the background | `docker compose up -d --build` |
| See logs | `docker compose logs -f` |
| Restart after editing config/prompt files | `docker compose up --build` |

Leads are saved on your laptop in `data/leads.json`, so they survive restarts.

**Without compose** (plain Docker):

```bash
docker build -t lead-triage-voice-agent .
docker run --rm -p 3000:3000 --env-file .env -v "$(pwd)/data:/app/data" lead-triage-voice-agent
```

(On Windows PowerShell, use `${PWD}/data` instead of `$(pwd)/data`.)

---

## Option B: Node.js (no Docker)

**Install:** Node.js 18 or newer. Get the **LTS** version from https://nodejs.org. Check it worked:

```bash
node -v      # should print v18 or higher
```

**Run** (in a terminal, inside the unzipped folder):

```bash
npm install
npm start
```

Open **http://localhost:3000**. Stop with `Ctrl + C`.

---

## Making a test call

1. Use **Chrome** (or Edge). **Wear headphones.** Without them, the agent hears its own voice through your
   speakers and keeps interrupting itself.
2. On the **Call** tab, fill in the inquiry, or click a sample: *Serious buyer*, *Price shopper* or *Just testing*.
3. Click **Start call** and allow microphone access when the browser asks.
4. The agent greets you. Play the prospect and talk normally. You can interrupt it, ask about the company,
   go off-topic, or be vague.
5. Watch the right-hand panel fill in as the agent learns things. When the agent wraps up, it hangs up
   by itself (or click **End call**) and the lead's score appears.
6. The **Lead queue** tab shows every lead sorted by priority. Click a row for the transcript and score breakdown.

Try the three samples, played as each kind of person, to see the ranking differ.

---

## Customising (no coding needed)

| Change | File |
|---|---|
| Company name, agent name, services, price ranges the agent may mention | `config/company.js` |
| The discovery topics the agent tries to cover | `config/questions.js` |
| Voice, speech model, LLM | `.env`, e.g. `VOICE_MODEL=aura-2-apollo-en` for a male voice |
| How the agent talks and wraps up | `buildPrompt()` in `agent.js` |
| Scoring weights and P1–P4 cut-offs | `scoring.js` |

After editing, restart: `Ctrl + C`, then `npm start`, or `docker compose up --build`.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| Yellow banner: "No Deepgram API key" | `.env` is missing, misnamed (`.env.txt`), or the key line is empty. Fix it and restart. |
| "Deepgram refused the connection (HTTP 401/403)" | The key is wrong or was deleted. Create a new one. |
| Other Deepgram error in the transcript | Check the terminal/logs for the full message. If it mentions a setting or model name, adjust `buildSettings()` in `agent.js` or the model names in `.env`. |
| Browser never asks for the microphone / "Microphone permission is needed" | Click the lock icon in the address bar → allow Microphone → reload. On Mac, also allow Chrome under *System Settings → Privacy & Security → Microphone*. |
| Agent keeps interrupting itself | Use headphones. |
| Agent replies while you're only pausing | Check that `.env` has `LISTEN_MODEL=flux-general-en` (an older `.env` may say `nova-3`). The server log should say `call started (Flux turn detection)`. Still too eager? Raise `EOT_THRESHOLD` to `0.85` or `0.9`. |
| Agent is slow to reply after you finish | Lower `EOT_THRESHOLD` to `0.7`. |
| Agent still sounds scripted | Try another voice (`VOICE_MODEL`), or a stronger LLM via `THINK_MODEL` if Deepgram lists one for your account. Tone rules are in `buildPrompt()` in `agent.js`. |
| Agent doesn't hear you | Check Chrome is using the right mic: lock icon → Site settings, or `chrome://settings/content/microphone`. |
| "Port 3000 is already in use" | Set `PORT=3001` in `.env` (for Docker, change the compose port mapping to `"3001:3000"`) and open http://localhost:3001. |
| Want to demo to someone on another computer | The mic only works on `localhost` or HTTPS. Use a tunnel such as `ngrok http 3000` or `cloudflared tunnel --url http://localhost:3000` and share the https link. |
| Reset all leads | Stop the app and delete `data/leads.json`. |

## Cost

Each call uses Deepgram's Voice Agent API, billed per minute of conversation from your Deepgram credit.
Check current pricing in the Deepgram console. A 5-minute test call costs well under a dollar.
