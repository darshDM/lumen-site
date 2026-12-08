// The discovery topics the agent tries to cover. They are a guide, not a script:
// the agent weaves them into conversation and is happy with ~60-70% coverage.
// `key` is the field the agent fills via the record_lead_info function.

export const topics = [
  { key: 'project_summary', label: 'What they want built', hint: 'What is the project or service they need, in their words?' },
  { key: 'problem_or_goal', label: 'Problem / business goal', hint: 'Why now? What problem does it solve or what outcome do they want?' },
  { key: 'current_situation', label: 'Current setup', hint: 'What do they use today? Is there an existing system, team or vendor?' },
  { key: 'timeline', label: 'Timeline', hint: 'When do they want to start, and is there a deadline driving it?' },
  { key: 'budget', label: 'Budget', hint: 'Do they have a budget or range in mind? Has it been approved?' },
  { key: 'decision_process', label: 'Decision maker / process', hint: 'Who else is involved in deciding? What is their role?' },
  { key: 'company_context', label: 'Company & size', hint: 'What does their company do, roughly how big is it?' },
  { key: 'vendor_evaluation', label: 'Other vendors', hint: 'Are they talking to other agencies or comparing quotes?' },
  { key: 'success_criteria', label: 'What success looks like', hint: 'How would they know the project went well?' },
  { key: 'next_step', label: 'Agreed next step', hint: 'Would they like a call with a consultant / proposal, and when?' },
];

export const TARGET_COVERAGE = 0.7;
