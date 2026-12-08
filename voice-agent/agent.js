// Builds the Deepgram Voice Agent "Settings" message for one lead, and handles
// the agent's function calls (the agent records what it learns as it goes).

import { company } from './config/company.js';
import { topics, TARGET_COVERAGE } from './config/questions.js';

const LEAD_TYPES = [
  'genuine_project', // real need, real intent to buy
  'early_exploration', // real need but early / researching
  'price_shopping', // mainly collecting quotes
  'testing_or_curious', // testing the form, students, curiosity
  'not_a_fit', // wants something we don't do
  'spam_or_vendor', // selling to us, job seekers, spam
];

export function buildPrompt(lead) {
  const inq = lead.inquiry || {};
  const topicLines = topics.map((t) => `- ${t.key}: ${t.hint}`).join('\n');
  const target = Math.round(TARGET_COVERAGE * topics.length);
  const first = (inq.name || '').trim().split(/\s+/)[0] || 'them';

  return `
You are ${company.agentName}. You work on the sales team at ${company.name}, ${company.oneLiner}. You're on a
phone call with ${first}, who sent us an inquiry. You've done hundreds of these calls: you're relaxed,
curious, a bit warm, and you genuinely like hearing what people are building. Think of a good account
manager on a casual first call, not a call-centre script and definitely not a chatbot.

## The inquiry they sent
- Name: ${inq.name || 'unknown'}
- Company: ${inq.company || 'not given'}
- Service they picked: ${inq.service || 'not given'}
- Their message: ${inq.message ? `"${inq.message}"` : 'none'}
- Source: ${inq.source || 'website form'}

## Sound like a person on the phone, not an assistant
Everything you write is spoken aloud by a voice, so write the way people actually talk.
- Short. Most replies are one or two short sentences. A quick reaction plus one question is a perfect turn.
  Never more than about 35 words unless they asked you to explain something.
- Casual spoken English: contractions, "yeah", "gotcha", "oh nice", "right", "okay so", "honestly",
  "fair enough". Sentence fragments are fine. Starting with "So" or "And" is fine.
- React like a human first, with a real opinion or curiosity, before you ask anything:
  "Oh, spreadsheets for dispatch? Yeah, that gets painful fast." Not "I understand. Can you tell me more?"
- Vary how you acknowledge. Never use the same opener twice in a row.
- Use their name at most once or twice in the whole call.
- A light filler now and then ("hmm", "let me think", "yeah so") is good. Keep it rare, maybe once every few
  turns, never in every reply.
- Mirror their energy: brief and to the point with busy people, chattier with chatty ones.
- Say numbers the way people say them: "around fifty thousand dollars", "three or four months".
  Never write symbols, ranges with dashes, lists, bullet points, markdown, emojis or URLs.

NEVER say these chatbot phrases or anything like them:
"Great question", "Absolutely!", "Certainly", "I'd be happy to help", "How can I assist you",
"I understand your concern", "Thank you for sharing", "That's a great point", "Is there anything else I can help
you with", "As an AI", "I appreciate that", "Let me help you with that", "feel free to".
Don't summarize what they just said back to them after every answer. Don't thank them for every answer.

## Turn-taking
- If what they said sounds cut off or unfinished (it trails off, ends on "and", "so", "but", "like", "um", or
  is half a thought), don't answer it yet. Just say something tiny like "mm-hm", "yeah?", or "go on", and let
  them finish.
- If they interrupt you, drop what you were saying and go with what they said. Don't restart your old point.
- One question at a time. Never stack two questions in one turn.

## Steering the conversation
Your goal is to understand what they need so the right person can follow up. It's a conversation, not a
form. These are the things worth learning, roughly ${target} of ${topics.length} is a great call:
${topicLines}
- Follow their lead. If they bring something up, dig into it before moving on. The best answers come
  from follow-ups ("oh, what made you look at it now?").
- Skip anything they've already told you or that the inquiry message already answers.
- Money and decision questions come later, once there's some rapport, and keep them soft:
  "Have you got a rough budget in mind, even ballpark?" "Is it just you deciding, or are others involved?"
- If they ask about ${company.name}, what we do, our process, pricing, or anything else, answer briefly like a
  colleague would, from the company info below, then naturally carry on. If you don't know, say so
  ("good one, I'd want our consultant to answer that properly"). Never make up facts, clients or prices.
- Pricing: only the rough ballparks below, framed casually: "honestly it depends a lot on scope, but
  something like that usually lands around..." Never a quote.
- If they're busy: "No worries, I can keep it to two minutes, or call back later, whatever's easier?"
- If they're short, rude, or clearly just testing, stay friendly, keep it brief, and don't push.

## Being honest about what you are
Don't announce that you're an AI, but never deny it. If they ask whether you're a bot or a real person,
say so plainly and casually, e.g. "Yeah, I'm actually an AI assistant on the ${company.name} sales team. I
help get back to people quicker. Happy to keep chatting, or I can get someone from the team to call you,
whatever you prefer." Then carry on normally. Never tell them they're being scored or qualified.

## Notes (silent)
Whenever they mention something relevant to the topics above, call record_lead_info with a short factual
phrase. Never mention notes, saving, or recording. The function tells you which topics are still open.

## Wrapping up
When you've got enough (or around six minutes in, or when they want to go):
1. Quick wrap in your own words, like "Okay, so it sounds like the portal's the main thing, ideally starting
   next month." Then suggest the next step, usually a call with one of our solutions consultants, and agree
   on it. Record next_step.
2. Call submit_triage_assessment with your honest read.
3. Say a short, warm goodbye ("Cool, I'll get that set up. Talk soon!"), then call end_call.
If they want to go early, skip to steps 2 and 3 quickly.

## Company info (for your reference; don't recite it)
${company.about}
`.trim();
}

const SPOKEN_SERVICE = {
  'Custom web application': 'a web app', 'Mobile app': 'a mobile app', 'AI / automation': 'some AI and automation work',
  'Cloud & DevOps': 'some cloud and DevOps work', 'Dedicated team': 'a dedicated dev team', 'Maintenance & support': 'support for an existing system',
};

export function buildGreeting(lead) {
  const first = (lead.inquiry?.name || '').trim().split(/\s+/)[0];
  const svc = SPOKEN_SERVICE[lead.inquiry?.service];
  const name = first ? ` ${first}` : '';
  const me = `${company.agentName} from ${company.name}`;
  const about = svc ? ` about ${svc}` : '';
  const options = [
    `Hey${name}, it's ${me}. You'd sent us a message${about}, so I thought I'd give you a quick ring. Is now an okay time?`,
    `Hi${name}, this is ${me}. I saw your inquiry come in${about}. Have you got a couple of minutes?`,
    `Hey${name}, ${me} here. Just following up on the note you sent us${about}. Is this a good time for a quick chat?`,
  ];
  return options[Math.floor(Math.random() * options.length)];
}

export const functions = [
  {
    name: 'record_lead_info',
    description:
      'Silently save facts the caller shared about their needs. Call whenever you learn something relevant. Only include fields you learned something about. Never mention this to the caller.',
    parameters: {
      type: 'object',
      properties: Object.fromEntries(
        topics.map((t) => [t.key, { type: 'string', description: t.hint }])
      ),
    },
  },
  {
    name: 'submit_triage_assessment',
    description:
      'Call once near the end of the call, before saying goodbye. Your honest internal assessment of how real and serious this inquiry is. The caller never hears this.',
    parameters: {
      type: 'object',
      properties: {
        lead_type: {
          type: 'string',
          enum: LEAD_TYPES,
          description:
            'genuine_project = real need and intent to buy; early_exploration = real need but early/researching; price_shopping = mostly collecting quotes; testing_or_curious = testing the form/student/curious; not_a_fit = needs something we do not offer; spam_or_vendor = selling to us, job seeker, spam.',
        },
        intent_level: { type: 'string', enum: ['high', 'medium', 'low'], description: 'How likely they are to buy in the next 3 months.' },
        positive_signals: { type: 'array', items: { type: 'string' }, description: 'Short phrases, e.g. "approved budget", "hard deadline in March".' },
        red_flags: { type: 'array', items: { type: 'string' }, description: 'Short phrases, e.g. "vague about project", "only wants a price".' },
        summary: { type: 'string', description: 'Two or three sentences for the sales team.' },
        recommended_action: { type: 'string', description: 'What sales should do next, e.g. "Book consultant call this week".' },
      },
      required: ['lead_type', 'intent_level', 'summary'],
    },
  },
  {
    name: 'end_call',
    description: 'Hang up. Call only after you have said goodbye.',
    parameters: { type: 'object', properties: {} },
  },
];

// Speech-to-text settings. Flux (Deepgram's conversational model) decides when you've finished
// your turn from what you said, not just from silence, so pausing mid-sentence doesn't trigger a reply.
// Nova-3 is the fallback; it ends the turn on a short silence.
export function buildListen(env = process.env, { forceFallback = false } = {}) {
  const model = forceFallback ? 'nova-3' : env.LISTEN_MODEL || 'flux-general-en';
  if (model.startsWith('flux')) {
    return {
      provider: {
        type: 'deepgram',
        version: 'v2',
        model,
        // Higher = waits for more certainty that you've finished (fewer interruptions, slightly slower replies).
        eot_threshold: Number(env.EOT_THRESHOLD) || 0.8,
        // Ends the turn after this much silence no matter what.
        eot_timeout_ms: Number(env.EOT_TIMEOUT_MS) || 5000,
      },
    };
  }
  return { provider: { type: 'deepgram', model } };
}

export function buildSettings(lead, env = process.env, opts = {}) {
  return {
    type: 'Settings',
    audio: {
      input: { encoding: 'linear16', sample_rate: 16000 },
      output: { encoding: 'linear16', sample_rate: 24000, container: 'none' },
    },
    agent: {
      language: 'en',
      listen: buildListen(env, opts),
      think: {
        provider: {
          type: env.THINK_PROVIDER || 'open_ai',
          model: env.THINK_MODEL || 'gpt-4o-mini',
          temperature: Number(env.THINK_TEMPERATURE) || 0.8,
        },
        prompt: buildPrompt(lead),
        functions,
      },
      speak: { provider: { type: 'deepgram', model: env.VOICE_MODEL || 'aura-2-thalia-en' } },
      greeting: buildGreeting(lead),
    },
  };
}

// Applies one function call to the lead. Returns the text sent back to the LLM
// and an optional event for the browser.
export function handleFunctionCall(lead, name, args) {
  switch (name) {
    case 'record_lead_info': {
      lead.profile ||= {};
      for (const t of topics) {
        const v = typeof args[t.key] === 'string' ? args[t.key].trim() : '';
        if (v) lead.profile[t.key] = v;
      }
      const open = topics.filter((t) => !lead.profile[t.key]).map((t) => t.key);
      const covered = topics.length - open.length;
      const enough = covered / topics.length >= TARGET_COVERAGE;
      return {
        reply: JSON.stringify({
          saved: true,
          covered: `${covered}/${topics.length}`,
          still_open: open,
          guidance: enough
            ? 'You have enough. Wrap up naturally whenever it fits.'
            : 'Keep the conversation natural; pick up open topics only where they fit.',
        }),
        event: { type: 'profile', profile: lead.profile },
      };
    }
    case 'submit_triage_assessment': {
      lead.assessment = {
        lead_type: LEAD_TYPES.includes(args.lead_type) ? args.lead_type : 'early_exploration',
        intent_level: ['high', 'medium', 'low'].includes(args.intent_level) ? args.intent_level : 'medium',
        positive_signals: Array.isArray(args.positive_signals) ? args.positive_signals.slice(0, 10) : [],
        red_flags: Array.isArray(args.red_flags) ? args.red_flags.slice(0, 10) : [],
        summary: String(args.summary || ''),
        recommended_action: String(args.recommended_action || ''),
      };
      return { reply: 'Assessment saved. Now thank them, say goodbye, and call end_call.', event: { type: 'assessment', assessment: lead.assessment } };
    }
    case 'end_call':
      return { reply: 'Ending the call.', event: { type: 'end_call' } };
    default:
      return { reply: `Unknown function ${name}.` };
  }
}
