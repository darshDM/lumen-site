// Everything the agent knows about "your" company. Replace with the real details:
// the agent answers caller questions from this text only, and says a specialist
// will follow up on anything it can't find here.

export const company = {
  name: 'Nimbus Labs',
  agentName: 'Maya',
  oneLiner: 'a software development and IT services company',
  about: `
Nimbus Labs builds custom software for small and mid-sized businesses and startups.
Founded 2016, about 60 engineers, offices in Pune and Austin; we work with clients in
North America, Europe, the Middle East and India.

Services:
- Custom web applications and SaaS products (React, Node.js, Python, .NET)
- Mobile apps (iOS, Android, React Native, Flutter)
- AI and automation: chatbots, document processing, LLM integrations, workflow automation
- Cloud and DevOps: AWS/Azure/GCP migration, CI/CD, cost optimisation
- Dedicated teams / staff augmentation (developers, QA, designers by the month)
- Maintenance and support of existing systems

How we work:
- Every project starts with a free 30-minute discovery call with a solutions consultant.
- Then a paid or free scoping phase (1-2 weeks) depending on size, ending in a fixed quote or a team proposal.
- Engagements: fixed price for well-defined scope, time-and-materials or monthly dedicated team otherwise.

Typical ballparks (only share as rough ranges, never as a quote):
- MVP web or mobile app: usually 3-4 months, roughly $25k-$60k.
- Larger platforms: $80k and up.
- Dedicated developer: roughly $3k-$6k per month depending on seniority.

Example work: a logistics tracking platform for a freight company, a telehealth mobile app,
an AI invoice-processing tool for an accounting firm, a cloud migration for a retail chain.
`.trim(),
};
