// Browser side: inquiry form, mic capture, agent audio playback with barge-in,
// live transcript, live lead profile, and the prioritised lead queue.

const $ = (s) => document.querySelector(s);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

let config = { topics: [] };
let call = null; // { ws, lead, micCtx, stream, node, player }

// ---------- setup ----------
init();
async function init() {
  config = await fetch('/api/config').then((r) => r.json());
  $('#companyName').textContent = `· ${config.company}`;
  $('#keyWarning').hidden = config.hasKey;
  renderTopics({});
  refreshQueue();
}

document.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => showView(b.dataset.view)));
function showView(v) {
  document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('active', b.dataset.view === v));
  $('#view-call').hidden = v !== 'call';
  $('#view-queue').hidden = v !== 'queue';
  if (v === 'queue') refreshQueue();
}

const PRESETS = {
  serious: { name: 'Priya Shah', company: 'Acme Freight', email: 'priya@acmefreight.com', service: 'Custom web application',
    message: 'We need a customer portal where shippers can book loads and track shipments. Our current system is spreadsheets + email. Looking to start next month.' },
  shopper: { name: 'Mark Lee', company: 'Lee Retail', email: 'mark@leeretail.co', service: 'Mobile app',
    message: 'How much for an app like Uber Eats? Need a rough price, comparing a few agencies.' },
  tester: { name: 'test', company: '', email: 'test@test.com', service: 'Other', message: 'hi' },
};
document.querySelectorAll('[data-preset]').forEach((b) => b.addEventListener('click', () => {
  const p = PRESETS[b.dataset.preset]; const f = $('#inquiryForm');
  for (const [k, v] of Object.entries(p)) f.elements[k].value = v;
}));

$('#inquiryForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (call) return;
  const body = Object.fromEntries(new FormData(e.target));
  const lead = await fetch('/api/leads', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json());
  startCall(lead);
});
$('#endBtn').addEventListener('click', () => hangUp());

// ---------- call ----------
async function startCall(lead) {
  resetCallUI();
  setState('thinking', 'Connecting…');
  $('#startBtn').disabled = true;

  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
  } catch {
    sys('Microphone permission is needed for the call.', true);
    $('#startBtn').disabled = false; setState('idle', 'Ready');
    return;
  }

  const player = new Player();
  const micCtx = new AudioContext();
  await micCtx.audioWorklet.addModule('/mic-worklet.js');
  const node = new AudioWorkletNode(micCtx, 'mic-processor');
  micCtx.createMediaStreamSource(stream).connect(node);

  const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/agent?lead=${lead.id}`);
  ws.binaryType = 'arraybuffer';
  call = { ws, lead, micCtx, stream, node, player, ending: false };

  node.port.onmessage = (ev) => { if (ws.readyState === 1) ws.send(ev.data); };

  ws.onmessage = (ev) => {
    if (ev.data instanceof ArrayBuffer) { player.play(ev.data); return; }
    const msg = JSON.parse(ev.data);
    switch (msg.type) {
      case 'ready': setState('listening', 'Live'); $('#endBtn').hidden = false; break;
      case 'transcript': addMessage(msg.role, msg.content); break;
      case 'user_speaking': player.stop(); setState('user', 'Listening…'); break;
      case 'thinking': setState('thinking', 'Thinking…'); break;
      case 'agent_speaking': setState('speaking', `${config.agentName} is speaking`); break;
      case 'agent_done': setTimeout(() => call && !call.ending && setState('listening', 'Live'), player.remaining() * 1000); break;
      case 'profile': renderTopics(msg.profile, true); break;
      case 'assessment': sys('Agent submitted its assessment'); break;
      case 'end_call':
        call.ending = true;
        setState('speaking', 'Wrapping up…');
        setTimeout(() => hangUp(), player.remaining() * 1000 + 700);
        break;
      case 'notice': sys(msg.message); break;
      case 'error': sys(msg.message, true); break;
    }
  };
  ws.onclose = () => { if (call && call.ws === ws) cleanup(true); };
}

function hangUp() {
  if (!call) return;
  call.ws.close();
  cleanup(true);
}

function cleanup(showResult) {
  const c = call; call = null;
  if (!c) return;
  c.stream.getTracks().forEach((t) => t.stop());
  c.node.disconnect(); c.micCtx.close(); c.player.close();
  $('#endBtn').hidden = true; $('#startBtn').disabled = false;
  setState('idle', 'Call ended');
  if (showResult) setTimeout(() => loadResult(c.lead.id), 600);
}

// Plays 24 kHz 16-bit PCM chunks back-to-back; stop() cuts it off for barge-in.
class Player {
  constructor() { this.ctx = new AudioContext({ sampleRate: 24000 }); this.next = 0; this.sources = new Set(); this.leftover = null; }
  play(buf) {
    let bytes = new Uint8Array(buf);
    if (this.leftover) { const m = new Uint8Array(this.leftover.length + bytes.length); m.set(this.leftover); m.set(bytes, this.leftover.length); bytes = m; this.leftover = null; }
    if (bytes.length % 2) { this.leftover = bytes.slice(-1); bytes = bytes.slice(0, -1); }
    if (!bytes.length) return;
    const pcm = new Int16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2);
    const audio = this.ctx.createBuffer(1, pcm.length, 24000);
    const ch = audio.getChannelData(0);
    for (let i = 0; i < pcm.length; i++) ch[i] = pcm[i] / 32768;
    const src = this.ctx.createBufferSource();
    src.buffer = audio; src.connect(this.ctx.destination);
    const t = Math.max(this.ctx.currentTime + 0.02, this.next);
    src.start(t); this.next = t + audio.duration;
    this.sources.add(src); src.onended = () => this.sources.delete(src);
  }
  stop() { for (const s of this.sources) { try { s.stop(); } catch {} } this.sources.clear(); this.next = 0; }
  remaining() { return Math.max(0, this.next - this.ctx.currentTime); }
  close() { this.stop(); this.ctx.close(); }
}

// ---------- call UI ----------
function setState(cls, text) { $('#orb').className = `orb ${cls}`; $('#status').textContent = text; }
function resetCallUI() { $('#transcript').innerHTML = ''; $('#resultBox').hidden = true; renderTopics({}); }
function addMessage(role, text) {
  const box = $('#transcript');
  const m = el('div', `msg ${role}`);
  m.append(el('span', 'who', role === 'user' ? 'Prospect' : config.agentName), document.createTextNode(text));
  box.append(m); box.scrollTop = box.scrollHeight;
}
function sys(text, err) { const box = $('#transcript'); box.append(el('div', `sys${err ? ' err' : ''}`, text)); box.scrollTop = box.scrollHeight; }

let lastProfile = {};
function renderTopics(profile, flash) {
  const list = $('#topicList'); list.innerHTML = '';
  let done = 0;
  for (const t of config.topics) {
    const v = profile[t.key];
    const li = el('li', v ? 'done' : '');
    if (v && flash && lastProfile[t.key] !== v) li.classList.add('flash');
    li.append(el('div', 't', t.label));
    if (v) { li.append(el('div', 'v', v)); done++; }
    list.append(li);
  }
  lastProfile = { ...profile };
  const n = config.topics.length || 1;
  $('#coverageFill').style.width = `${(done / n) * 100}%`;
  $('#coverageText').textContent = `${done} / ${n} topics`;
}

async function loadResult(id) {
  const lead = await fetch(`/api/leads/${id}`).then((r) => r.json());
  renderTopics(lead.profile || {});
  const box = $('#resultBox'); box.innerHTML = ''; box.hidden = false;
  box.append(resultView(lead));
  refreshQueue();
}

function resultView(lead) {
  const wrap = el('div');
  if (!lead.priority) { wrap.append(el('p', 'muted', 'No conversation happened, so no score. Lead marked as "no answer".')); return wrap; }
  const top = el('div', 'score-big');
  top.append(el('span', 'num', lead.score));
  const right = el('div');
  right.append(el('span', `badge ${lead.priority.level}`, `${lead.priority.level} · ${lead.priority.label}`), el('div', 'small muted', lead.priority.action));
  top.append(right); wrap.append(top);
  const a = lead.assessment;
  if (a) {
    wrap.append(el('p', '', a.summary));
    if (a.recommended_action) wrap.append(el('p', 'small', `Next: ${a.recommended_action}`));
    const tags = el('div', 'tags');
    a.positive_signals.forEach((s) => tags.append(el('span', 'tag', s)));
    a.red_flags.forEach((s) => tags.append(el('span', 'tag bad', s)));
    wrap.append(tags);
  }
  const tbl = el('table', 'breakdown');
  for (const b of lead.breakdown) {
    const tr = el('tr');
    tr.append(el('td', '', b.label), el('td', b.points < 0 ? 'neg' : '', b.max ? `${b.points} / ${b.max}` : `${b.points}`));
    tbl.append(tr);
  }
  wrap.append(tbl);
  return wrap;
}

// ---------- queue ----------
async function refreshQueue() {
  const leads = await fetch('/api/leads').then((r) => r.json());
  $('#queueCount').textContent = leads.length;
  $('#emptyQueue').hidden = leads.length > 0;
  const body = $('#leadRows'); body.innerHTML = '';
  for (const l of leads) {
    const tr = el('tr', 'click');
    const pr = el('td');
    pr.append(l.priority ? el('span', `badge ${l.priority.level}`, `${l.priority.level} ${l.priority.label}`) : el('span', 'badge none', l.status.replace('_', ' ')));
    const who = el('td'); who.append(el('div', '', l.inquiry.name || '—'), el('div', 'small muted', l.inquiry.company || ''));
    tr.append(
      pr,
      el('td', '', l.score ?? '—'),
      who,
      el('td', 'small', l.inquiry.service),
      el('td', 'small', l.assessment ? `${l.assessment.lead_type.replace(/_/g, ' ')} · ${l.assessment.intent_level} intent` : '—'),
      el('td', 'small sum', l.assessment?.summary || l.inquiry.message || ''),
      el('td', 'small', l.assessment?.recommended_action || l.priority?.action || '—'),
    );
    const del = el('td'); const x = el('button', 'icon-btn', '🗑'); x.title = 'Delete';
    x.addEventListener('click', async (e) => { e.stopPropagation(); if (confirm('Delete this lead?')) { await fetch(`/api/leads/${l.id}`, { method: 'DELETE' }); refreshQueue(); } });
    del.append(x); tr.append(del);
    tr.addEventListener('click', () => openLead(l.id));
    body.append(tr);
  }
}

async function openLead(id) {
  const l = await fetch(`/api/leads/${id}`).then((r) => r.json());
  const b = $('#drawerBody'); b.innerHTML = '';
  b.append(el('h2', '', `${l.inquiry.name || 'Lead'}${l.inquiry.company ? ' · ' + l.inquiry.company : ''}`));
  b.append(el('div', 'small muted', `${new Date(l.createdAt).toLocaleString()} · ${l.inquiry.email || ''} · ${l.callSeconds ? Math.round(l.callSeconds / 60 * 10) / 10 + ' min call' : ''}`));
  b.append(el('h3', '', 'Score'), resultView(l));
  b.append(el('h3', '', 'Original inquiry'), el('p', '', `${l.inquiry.service}: ${l.inquiry.message || '(no message)'}`));
  const kv = el('dl', 'kv');
  for (const t of config.topics) { kv.append(el('dt', '', t.label), el('dd', '', l.profile?.[t.key] || '—')); }
  b.append(el('h3', '', 'Discovery'), kv);
  b.append(el('h3', '', 'Transcript'));
  const tr = el('div', 'transcript');
  (l.transcript || []).forEach((m) => { const d = el('div', `msg ${m.role}`); d.append(el('span', 'who', m.role === 'user' ? 'Prospect' : config.agentName), document.createTextNode(m.content)); tr.append(d); });
  b.append(tr);
  $('#drawer').hidden = false;
}
$('#drawerClose').addEventListener('click', () => { $('#drawer').hidden = true; });
$('#drawer').addEventListener('click', (e) => { if (e.target.id === 'drawer') $('#drawer').hidden = true; });
