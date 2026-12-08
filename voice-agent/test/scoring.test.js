import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreLead } from '../scoring.js';
import { handleFunctionCall } from '../agent.js';

const talk = (n) => Array.from({ length: n }, () => ({ role: 'user', content: 'we need a portal for our shippers to book and track loads quickly' }));

test('a serious, well-qualified lead ranks P1', () => {
  const lead = { profile: {}, transcript: talk(10) };
  handleFunctionCall(lead, 'record_lead_info', {
    project_summary: 'Customer portal for booking loads', problem_or_goal: 'Replace spreadsheets and email',
    timeline: 'Start next month, deadline in March', budget: 'Around $50k, approved', decision_process: 'I am the COO and have final say',
    company_context: 'Freight broker, 120 staff', next_step: 'Consultant call Thursday',
  });
  handleFunctionCall(lead, 'submit_triage_assessment', { lead_type: 'genuine_project', intent_level: 'high', summary: 'Real project.' });
  const r = scoreLead(lead);
  assert.equal(r.priority.level, 'P1', JSON.stringify(r));
});

test('a tester ranks P4, and is still scored rather than rejected', () => {
  const lead = { profile: {}, transcript: [{ role: 'user', content: 'just testing lol' }] };
  handleFunctionCall(lead, 'submit_triage_assessment', { lead_type: 'testing_or_curious', intent_level: 'low', red_flags: ['testing the form'], summary: 'Testing.' });
  const r = scoreLead(lead);
  assert.equal(r.priority.level, 'P4');
  assert.ok(r.score >= 0);
});

test('a price shopper lands below a genuine lead', () => {
  const lead = { profile: {}, transcript: talk(4) };
  handleFunctionCall(lead, 'record_lead_info', { project_summary: 'Food delivery app', budget: 'not sure', vendor_evaluation: 'comparing 5 agencies' });
  handleFunctionCall(lead, 'submit_triage_assessment', { lead_type: 'price_shopping', intent_level: 'low', red_flags: ['only wants a price'], summary: 'Shopping.' });
  const r = scoreLead(lead);
  assert.ok(['P3', 'P4'].includes(r.priority.level), JSON.stringify(r));
});
