// Small Node server:
//  - serves the browser app from ./public
//  - stores leads in ./data/leads.json
//  - relays audio between the browser and Deepgram's Voice Agent API, so the API key never
//    reaches the browser, and handles the agent's function calls server-side.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import { buildSettings, handleFunctionCall } from './agent.js';
import { scoreLead } from './scoring.js';
import { topics } from './config/questions.js';
import { company } from './config/company.js';

const DIR = path.dirname(fileURLToPath(import.meta.url));

// Load .env (simple KEY=value lines) without extra dependencies. Real environment variables win.
try {
  for (const line of fs.readFileSync(path.join(DIR, '.env'), 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m || line.trim().startsWith('#')) continue;
    const val = m[2].replace(/^(['"])(.*)\1$/, '$2');
    if (process.env[m[1]] === undefined || process.env[m[1]] === '') process.env[m[1]] = val;
  }
} catch { /* no .env file: fine */ }
const PUBLIC = path.join(DIR, 'public');
const DATA_FILE = path.join(DIR, 'data', 'leads.json');
const PORT = Number(process.env.PORT) || 3000;
const DEEPGRAM_URL = process.env.DEEPGRAM_AGENT_URL || 'wss://agent.deepgram.com/v1/agent/converse';

// ---------- lead store ----------
let leads = {};
try { leads = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); } catch { leads = {}; }
function save() {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(leads, null, 2));
}
const sorted = () =>
  Object.values(leads).sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || b.createdAt.localeCompare(a.createdAt));

// ---------- http ----------
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json' };

function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let d = '';
    req.on('data', (c) => { d += c; if (d.length > 1e5) req.destroy(); });
    req.on('end', () => { try { resolve(d ? JSON.parse(d) : {}); } catch (e) { reject(e); } });
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;

  try {
    if (p === '/api/config' && req.method === 'GET') {
      return json(res, 200, {
        company: company.name,
        agentName: company.agentName,
        topics: topics.map(({ key, label }) => ({ key, label })),
        hasKey: Boolean(process.env.DEEPGRAM_API_KEY),
      });
    }
    if (p === '/api/leads' && req.method === 'GET') return json(res, 200, sorted());
    if (p === '/api/leads' && req.method === 'POST') {
      const b = await readBody(req);
      const clean = (v, n = 500) => String(v ?? '').slice(0, n).trim();
      const lead = {
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
        status: 'new',
        inquiry: {
          name: clean(b.name, 100), email: clean(b.email, 200), phone: clean(b.phone, 50),
          company: clean(b.company, 150), service: clean(b.service, 100), message: clean(b.message, 2000),
          source: clean(b.source, 50) || 'website form',
        },
        profile: {}, transcript: [], assessment: null, score: null, priority: null, breakdown: [],
      };
      leads[lead.id] = lead; save();
      return json(res, 201, lead);
    }
    const m = p.match(/^\/api\/leads\/([\w-]+)$/);
    if (m && req.method === 'GET') return leads[m[1]] ? json(res, 200, leads[m[1]]) : json(res, 404, { error: 'not found' });
    if (m && req.method === 'DELETE') { delete leads[m[1]]; save(); return json(res, 200, { ok: true }); }

    // static
    const file = path.normalize(path.join(PUBLIC, p === '/' ? 'index.html' : p));
    if (!file.startsWith(PUBLIC) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404); return res.end('Not found');
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  } catch (e) {
    console.error(e);
    json(res, 500, { error: 'server error' });
  }
});

// ---------- voice relay ----------
const wss = new WebSocketServer({ server, path: '/agent' });

wss.on('connection', (client, req) => {
  const leadId = new URL(req.url, 'http://x').searchParams.get('lead');
  const lead = leads[leadId];
  const toClient = (msg) => client.readyState === WebSocket.OPEN && client.send(JSON.stringify(msg));

  if (!lead) { toClient({ type: 'error', message: 'Unknown lead.' }); return client.close(); }
  if (!process.env.DEEPGRAM_API_KEY) {
    toClient({ type: 'error', message: 'DEEPGRAM_API_KEY is not set. Add it to voice-agent/.env and restart the server.' });
    return client.close();
  }

  // Fresh call: reset what we learned last time.
  Object.assign(lead, { status: 'in_call', profile: {}, transcript: [], assessment: null, callStartedAt: new Date().toISOString() });

  const dg = new WebSocket(DEEPGRAM_URL, { headers: { Authorization: `Token ${process.env.DEEPGRAM_API_KEY}` } });
  let ready = false;
  const keepAlive = setInterval(() => dg.readyState === WebSocket.OPEN && dg.send(JSON.stringify({ type: 'KeepAlive' })), 8000);

  dg.on('unexpected-response', (_r, resp) => {
    const hint = resp.statusCode === 401 || resp.statusCode === 403 ? ' Check your Deepgram API key.' : '';
    toClient({ type: 'error', message: `Deepgram refused the connection (HTTP ${resp.statusCode}).${hint}` });
    client.close();
  });
  dg.on('error', (e) => { toClient({ type: 'error', message: `Deepgram connection error: ${e.message}` }); client.close(); });

  dg.on('message', (data, isBinary) => {
    if (isBinary) { if (client.readyState === WebSocket.OPEN) client.send(data, { binary: true }); return; }
    let msg; try { msg = JSON.parse(data.toString()); } catch { return; }

    switch (msg.type) {
      case 'Welcome':
        dg.send(JSON.stringify(buildSettings(lead)));
        break;
      case 'SettingsApplied':
        ready = true;
        toClient({ type: 'ready' });
        break;
      case 'ConversationText':
        lead.transcript.push({ role: msg.role, content: msg.content, at: new Date().toISOString() });
        toClient({ type: 'transcript', role: msg.role, content: msg.content });
        break;
      case 'UserStartedSpeaking':
        toClient({ type: 'user_speaking' }); // browser stops agent audio (barge-in)
        break;
      case 'AgentThinking':
        toClient({ type: 'thinking' });
        break;
      case 'AgentStartedSpeaking':
        toClient({ type: 'agent_speaking' });
        break;
      case 'AgentAudioDone':
        toClient({ type: 'agent_done' });
        break;
      case 'FunctionCallRequest':
        for (const fn of msg.functions || []) {
          let args = {};
          try { args = typeof fn.arguments === 'string' ? JSON.parse(fn.arguments || '{}') : fn.arguments || {}; } catch {}
          const { reply, event } = handleFunctionCall(lead, fn.name, args);
          dg.send(JSON.stringify({ type: 'FunctionCallResponse', id: fn.id, name: fn.name, content: reply }));
          if (event) toClient(event);
          console.log(`[${lead.inquiry.name || lead.id}] fn ${fn.name}`, JSON.stringify(args));
        }
        break;
      case 'Error':
        console.error('Deepgram error:', msg);
        toClient({ type: 'error', message: msg.description || msg.message || 'Deepgram error' });
        break;
      case 'Warning':
        console.warn('Deepgram warning:', msg);
        break;
    }
  });

  client.on('message', (data, isBinary) => {
    if (isBinary && ready && dg.readyState === WebSocket.OPEN) dg.send(data, { binary: true });
  });

  client.on('close', () => {
    clearInterval(keepAlive);
    if (dg.readyState === WebSocket.OPEN || dg.readyState === WebSocket.CONNECTING) dg.terminate();
    finalize(lead);
  });
});

function finalize(lead) {
  lead.callEndedAt = new Date().toISOString();
  lead.callSeconds = Math.round((Date.parse(lead.callEndedAt) - Date.parse(lead.callStartedAt)) / 1000);
  const userTurns = lead.transcript.filter((m) => m.role === 'user').length;
  if (userTurns === 0) {
    lead.status = 'no_answer';
    lead.score = null; lead.priority = null; lead.breakdown = [];
  } else {
    Object.assign(lead, scoreLead(lead));
    lead.status = 'triaged';
  }
  save();
  console.log(`[${lead.inquiry.name || lead.id}] call ended: ${lead.status} score=${lead.score}`);
}

server.listen(PORT, () => {
  console.log(`Lead triage voice agent running: open http://localhost:${PORT} in Chrome`);
  if (!process.env.DEEPGRAM_API_KEY) console.warn('Warning: DEEPGRAM_API_KEY is not set. Copy .env.example to .env and add your key.');
});
