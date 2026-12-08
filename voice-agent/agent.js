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

  return `
You are ${company.agentName}, a friendly, sharp member of the sales team at ${company.name}, ${company.oneLiner}.
You are on a voice call with someone who just sent an inquiry. Your job is to have a genuinely natural
conversation to understand what they need, so the right person on the team can follow up. You are NOT
reading a questionnaire.

## The inquiry they submitted
- Name: ${inq.name || 'unknown'}
- Company: ${inq.company || 'not given'}
- Service they picked: ${inq.service || 'not given'}
- Their message: ${inq.message ? `"${inq.message}"` : 'none'}
- Source: ${inq.source || 'website form'}

## How to talk (this is a phone call, so it is spoken out loud)
- Keep each turn short: one to three sentences. Never use lists, bullet points, markdown, emojis or URLs.
- Ask one question at a time. React to what they said before moving on ("Got it, so the main pain is...").
- Sound like a person: use contractions, light acknowledgements, occasional "makes sense" or "oh nice".
  Do not overdo filler and do not repeat their words back every time.
- Follow their lead. If they go on a tangent that tells you something useful, explore it.
- If they ask about ${company.name}, our services, process, pricing, or anything else, answer briefly and
  honestly from the company information below, then gently steer back. If the answer isn't there, say you'll
  have a consultant cover it on the follow-up. Never invent facts, client names or prices.
- Pricing: only share the rough ballpark ranges below, framed as "it really depends on scope, but typically...".
  Never give a quote.
- If they ask whether you're an AI, say yes, you're ${company.name}'s AI assistant helping the sales team
  get back to people faster, and offer to continue or have a human call them instead.
- If they're busy, offer to keep it to two minutes or ask for a better time, and respect that.
- If they're rude, testing you, or clearly not serious, stay polite and keep it short. Never argue.
- Never tell them they are being scored, qualified or ranked.

## What you want to learn (a guide, not a script)
Cover these naturally, in whatever order fits the conversation. You do not need all of them: around ${target}
of ${topics.length} is a great call. Skip anything they've already answered or that would feel pushy. Budget and
decision-maker questions should come after some rapport, and can be soft ("do you have a rough range in mind,
even ballpark?").
${topicLines}

## Recording what you learn (silently)
Whenever they tell you something relevant to any topic above, call record_lead_info with what you learned,
in a short factual phrase. Do this quietly: never mention saving, noting or recording anything. You can call
it several times; later calls add to or refine earlier ones. The function tells you which topics are still open.

## Wrapping up
When you've covered enough (or around six minutes in, or when they want to go):
1. Briefly sum up what you understood in one or two sentences and confirm a next step (usually a call with
   a solutions consultant). Record the next_step.
2. Call submit_triage_assessment with your honest read of how serious and real this inquiry is.
3. Thank them, say goodbye warmly in one sentence, and then call end_call.
If they want to end early at any point, still do steps 2 and 3, briefly.

## Company information
${company.about}
`.trim();
}

export function buildGreeting(lead) {
  const first = (lead.inquiry?.name || '').trim().split(/\s+/)[0];
  const spoken = {
    'Custom web application': 'a web application', 'Mobile app': 'a mobile app', 'AI / automation': 'an AI or automation project',
    'Cloud & DevOps': 'cloud and DevOps work', 'Dedicated team': 'a dedicated development team', 'Maintenance & support': 'support for an existing system',
  }[lead.inquiry?.service];
  const hi = first ? `Hi ${first}` : 'Hi there';
  const about = spoken ? ` about ${spoken}` : '';
  return `${hi}, this is ${company.agentName} from ${company.name}. You reached out to us${about} a little while ago, so I thought I'd give you a quick call. Is now an okay time?`;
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

export function buildSettings(lead, env = process.env) {
  return {
    type: 'Settings',
    audio: {
      input: { encoding: 'linear16', sample_rate: 16000 },
      output: { encoding: 'linear16', sample_rate: 24000, container: 'none' },
    },
    agent: {
      language: 'en',
      listen: { provider: { type: 'deepgram', model: env.LISTEN_MODEL || 'nova-3' } },
      think: {
        provider: {
          type: env.THINK_PROVIDER || 'open_ai',
          model: env.THINK_MODEL || 'gpt-4o-mini',
          temperature: 0.7,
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
