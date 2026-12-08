# Lead Triage Voice Agent (POC)

A browser voice agent that "calls" an inbound IT-services lead, has a natural discovery conversation,
and ranks the lead in a prioritised queue. Nobody is rejected: the score only sets the order in which
the sales team follows up.

Built on the **Deepgram Voice Agent API**: Deepgram handles speech-to-text (Nova-3), the LLM
(Deepgram-managed `gpt-4o-mini` by default, no separate OpenAI key) and the voice (Aura-2), in a single
real-time connection with barge-in (you can interrupt the agent).

## Run it

**Full step-by-step guide for Mac and Windows, with troubleshooting: [SETUP.md](SETUP.md).**

Quick version. First create `.env` from `.env.example` and paste your `DEEPGRAM_API_KEY`. Then:

```bash
# Docker
docker compose up --build

# or Node.js 18+
npm install && npm start
```

Open http://localhost:3000 in Chrome, **wear headphones** (so the agent doesn't hear itself), fill in
an inquiry (or click a sample), press **Start call**, and play the prospect.

## How it works

```
Browser (mic 16 kHz PCM) ⇄ Node server (/agent WebSocket, holds the API key) ⇄ Deepgram Voice Agent
                                     │
                                     ├─ handles function calls  → builds the lead profile live
                                     └─ on hang-up               → scores the lead → data/leads.json
```

1. **Inquiry**: the form stands in for the website form or CRM webhook. Name, service and message
   are put into the agent's prompt, so it opens with context ("You reached out about a mobile app…").
2. **Conversation**: the prompt (`agent.js`) tells the agent to talk like a person: short turns, one
   question at a time, follow tangents, answer questions about the company from `config/company.js`,
   and treat the 10 discovery topics (`config/questions.js`) as a guide, aiming for about 70%.
3. **Silent note-taking**: whenever the prospect says something relevant, the agent calls
   `record_lead_info`. The response tells the agent which topics are still open, so it can steer
   gently. You can watch the "What the agent learned" panel fill in live.
4. **Assessment**: before saying goodbye the agent calls `submit_triage_assessment` with its read:
   lead type (genuine project, early exploration, price shopping, testing/curious, not a fit,
   spam/vendor), buying intent, positive signals, red flags, a summary and a recommended next step.
   Then it calls `end_call` and the browser hangs up once the goodbye has finished playing.
5. **Scoring** (`scoring.js`): a transparent 0–100 score made of discovery coverage, budget clarity,
   timeline urgency, decision authority, project clarity, engagement, and the agent's judgement minus red
   flags. The score maps to **P1 Hot (≥70) / P2 Warm (≥45) / P3 Nurture (≥25) / P4 Low**. Every lead shows
   its breakdown, so the sales team can see *why* it ranked where it did.

## Customise

| What | Where |
|---|---|
| Company facts, services, price ballparks the agent may quote | `config/company.js` |
| Discovery topics and target coverage | `config/questions.js` |
| Tone, conversation rules, wrap-up behaviour | `buildPrompt()` in `agent.js` |
| Scoring weights and P1–P4 thresholds | `scoring.js` |
| Voice / STT / LLM | `.env` (`VOICE_MODEL`, `LISTEN_MODEL`, `THINK_PROVIDER`, `THINK_MODEL`) |

Voices to try: `aura-2-thalia-en`, `aura-2-andromeda-en`, `aura-2-asteria-en`, `aura-2-apollo-en`, `aura-2-orion-en`.

## Tests

`npm test` runs the scoring tests (a serious lead lands P1, a price shopper P3/P4, a tester P4).

## Toward production

- **Phone calls**: swap the browser for Twilio (or similar) Media Streams. Deepgram accepts `mulaw` at
  8 kHz, so it is the same server relay with a different audio format in `buildSettings()`.
- **Lead intake**: replace the form with a webhook from the website, HubSpot or Salesforce; trigger
  the outbound call automatically; write the score, summary and transcript back to the CRM.
- **Storage**: replace `data/leads.json` with a database.
- **Compliance**: call-recording consent and AI disclosure rules vary by country. The agent already
  admits it is an AI when asked; you may want it to say so up front.
