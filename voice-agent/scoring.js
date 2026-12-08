// Turns what the agent learned into a 0-100 priority score with a readable
// breakdown. Nobody is rejected: the score only orders the sales queue.
// Tune the weights here.

import { topics } from './config/questions.js';

const TYPE_POINTS = {
  genuine_project: 25,
  early_exploration: 12,
  price_shopping: 6,
  not_a_fit: 0,
  testing_or_curious: -5,
  spam_or_vendor: -25,
};
const INTENT_POINTS = { high: 10, medium: 5, low: 0 };

const has = (s) => typeof s === 'string' && s.trim().length > 0;
const vague = (s) => /\b(not sure|no idea|don'?t know|unsure|tbd|depends|n\/?a|none|no budget)\b/i.test(s || '');

export function scoreLead(lead) {
  const p = lead.profile || {};
  const a = lead.assessment;
  const transcript = lead.transcript || [];
  const parts = [];
  const add = (label, points, max) => parts.push({ label, points: Math.round(points), max });

  // 1. Coverage of discovery topics (how much they were willing to share)
  const covered = topics.filter((t) => has(p[t.key])).length;
  add(`Discovery coverage (${covered}/${topics.length} topics)`, (covered / topics.length) * 20, 20);

  // 2. Budget
  let budget = 0;
  if (has(p.budget)) budget = vague(p.budget) ? 3 : /\d|k\b|lakh|crore|million|approved|allocated/i.test(p.budget) ? 12 : 7;
  add('Budget clarity', budget, 12);

  // 3. Timeline (sooner and concrete scores higher)
  let timeline = 0;
  if (has(p.timeline)) {
    const t = p.timeline.toLowerCase();
    if (vague(t) || /someday|eventually|next year|no rush/.test(t)) timeline = 3;
    else if (/asap|immediately|urgent|this (week|month)|next (week|month)|deadline|\b[1-3] ?(weeks?|months?)\b/.test(t)) timeline = 12;
    else timeline = 8;
  }
  add('Timeline urgency', timeline, 12);

  // 4. Decision authority
  let decision = 0;
  if (has(p.decision_process)) {
    const d = p.decision_process.toLowerCase();
    if (/\b(i decide|i'?m the decision|my decision|owner|founder|ceo|cto|coo|director|head of|vp|partner|final say)\b/.test(d)) decision = 8;
    else if (vague(d)) decision = 2;
    else decision = 5;
  }
  add('Decision authority', decision, 8);

  // 5. Clear problem / project
  let clarity = 0;
  if (has(p.project_summary)) clarity += 4;
  if (has(p.problem_or_goal)) clarity += 4;
  add('Clear project & goal', clarity, 8);

  // 6. Engagement in the conversation
  const userTurns = transcript.filter((m) => m.role === 'user');
  const words = userTurns.reduce((n, m) => n + m.content.split(/\s+/).filter(Boolean).length, 0);
  const engagement = Math.min(10, userTurns.length * 0.6 + words / 40);
  add(`Engagement (${userTurns.length} replies, ${words} words)`, engagement, 10);

  // 7. Agent's judgement of the call
  if (a) {
    add(`Agent read: ${a.lead_type.replace(/_/g, ' ')}`, TYPE_POINTS[a.lead_type] ?? 0, 25);
    add(`Buying intent: ${a.intent_level}`, INTENT_POINTS[a.intent_level] ?? 0, 10);
    if (a.red_flags.length) add(`Red flags (${a.red_flags.length})`, -Math.min(15, a.red_flags.length * 5), 0);
  } else {
    add('No agent assessment (call ended early)', 0, 35);
  }

  const raw = parts.reduce((s, x) => s + x.points, 0);
  const score = Math.max(0, Math.min(100, raw));
  return { score, priority: priorityFor(score), breakdown: parts };
}

export function priorityFor(score) {
  if (score >= 70) return { level: 'P1', label: 'Hot', action: 'Call back today' };
  if (score >= 45) return { level: 'P2', label: 'Warm', action: 'Follow up within 48h' };
  if (score >= 25) return { level: 'P3', label: 'Nurture', action: 'Send info, check in later' };
  return { level: 'P4', label: 'Low', action: 'Automated follow-up only' };
}
