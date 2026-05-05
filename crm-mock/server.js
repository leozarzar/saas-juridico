// CRM Mock — HTTP API + static file server + WebSocket
const http = require('http');
const fs   = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

const PORT    = 7003;
const WS_PORT = 7004;

// ─── helpers ────────────────────────────────────────────────────────────────
const rand    = (a) => a[Math.floor(Math.random() * a.length)];
const randInt = (lo, hi) => Math.floor(Math.random() * (hi - lo + 1)) + lo;
const uid     = (prefix) => prefix + Math.random().toString(36).slice(2, 10);
const now     = () => new Date().toISOString();

const VALID_STATUSES = ['novo_lead','em_contato','reuniao_marcada','em_analise','proposta_enviada','contratado','em_execucao','encerrado'];
const VALID_PROBS    = ['low', 'mid', 'high'];

function makeSparkData() {
  const arr = []; let v = 50;
  for (let i = 0; i < 12; i++) { v = Math.max(5, Math.min(95, v + randInt(-15, 15))); arr.push(v); }
  return arr;
}

// ─── in-memory stores ────────────────────────────────────────────────────────
const FIRST = ['Alice','Bob','Carlos','Diana','Eduardo','Fernanda','Gustavo','Helena','Igor','Julia','Kai','Larissa'];
const LAST  = ['Silva','Santos','Oliveira','Costa','Pereira','Lima','Souza','Ferreira'];
const SOURCES = ['ORGANIC','SB2024','AFF20','DTJ25','SUMMER2','REF2024','GOOGLE','LINKEDIN'];

function seedLead() {
  const name = `${rand(FIRST)} ${rand(LAST)}`;
  return {
    id: uid('l_'),
    name,
    email: name.toLowerCase().replace(/\s/g, '.') + '@acme.com',
    source: rand(SOURCES),
    status: rand(['novo_lead','em_contato','reuniao_marcada','em_analise']),
    probability: rand(VALID_PROBS),
    interest: makeSparkData(),
    legalType: null,
    phone: null,
    message: null,
    lastAction: new Date(Date.now() - randInt(0, 30) * 86400000).toISOString(),
    createdAt: new Date(Date.now() - randInt(0, 90) * 86400000).toISOString(),
  };
}

const db = {
  leads:      Array.from({ length: 20 }, seedLead),
  activities: [],
  events:     [],
};

// seed a few activities
const ACT_TYPES = ['call', 'email', 'meeting', 'note'];
db.activities = db.leads.slice(0, 8).map(l => ({
  id: uid('a_'),
  type: rand(ACT_TYPES),
  leadId: l.id,
  leadName: l.name,
  description: `Follow-up with ${l.name}`,
  timestamp: new Date(Date.now() - randInt(0, 7) * 86400000).toISOString(),
  createdAt: now(),
}));

// seed a few calendar events
const EVENT_TITLES = ['Product demo', 'Discovery call', 'Follow-up', 'Contract review'];
db.events = db.leads.slice(0, 5).map(l => ({
  id: uid('e_'),
  title: rand(EVENT_TITLES),
  leadId: l.id,
  leadName: l.name,
  date: new Date(Date.now() + randInt(1, 30) * 86400000).toISOString().slice(0, 10),
  time: `${randInt(9, 17)}:00`,
  notes: null,
  createdAt: now(),
}));

// ─── request helpers ─────────────────────────────────────────────────────────
function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', chunk => { raw += chunk; if (raw.length > 1e6) reject(new Error('payload too large')); });
    req.on('end', () => { try { resolve(JSON.parse(raw || '{}')); } catch { reject(new Error('invalid json')); } });
    req.on('error', reject);
  });
}

function json(res, status, body) {
  const data = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(data);
}

function notFound(res, msg = 'not found') { json(res, 404, { error: msg }); }
function badRequest(res, msg)             { json(res, 400, { error: msg }); }

// ─── broadcast ───────────────────────────────────────────────────────────────
let wss; // assigned after server starts
function broadcast(type, payload) {
  if (!wss) return;
  const msg = JSON.stringify({ type, payload });
  wss.clients.forEach(c => { if (c.readyState === 1) c.send(msg); });
}

// ─── router ──────────────────────────────────────────────────────────────────
const TEMP_TO_PROB = { quente: 'high', morno: 'mid', frio: 'low' };

async function handleApi(req, res) {
  const { method } = req;
  const url = req.url.split('?')[0]; // strip query string

  // ── Leads ────────────────────────────────────────────────────────────────

  // GET /api/leads
  if (method === 'GET' && url === '/api/leads') {
    return json(res, 200, db.leads);
  }

  // POST /api/leads
  if (method === 'POST' && url === '/api/leads') {
    const body = await readBody(req);
    const name = body.nome || body.name || 'Sem nome';
    const lead = {
      id: uid('l_'),
      name,
      email: body.email || name.toLowerCase().replace(/[^a-z0-9]/g, '.').replace(/\.+/g, '.') + '@acme.com',
      source: (body.origem || body.source || 'ORGANIC').toUpperCase().slice(0, 10),
      status: 'novo_lead',
      probability: TEMP_TO_PROB[body.temperatura] || body.probability || 'mid',
      interest: makeSparkData(),
      legalType: body.tipo || body.legalType || null,
      phone: body.telefone || body.phone || null,
      message: body.mensagem || body.message || null,
      conversaResumida: body.conversaResumida || null,
      lastAction: now(),
      createdAt: now(),
    };
    if (!VALID_PROBS.includes(lead.probability)) lead.probability = 'mid';
    db.leads.unshift(lead);
    broadcast('lead.created', lead);
    console.log(`[api] lead created: ${lead.name}`);
    return json(res, 201, lead);
  }

  // GET /api/leads/:id
  const leadMatch = url.match(/^\/api\/leads\/([^/]+)$/);
  if (leadMatch) {
    const id = leadMatch[1];

    if (method === 'GET') {
      const lead = db.leads.find(l => l.id === id);
      if (!lead) return notFound(res, `lead ${id} not found`);
      return json(res, 200, lead);
    }

    if (method === 'PATCH') {
      const lead = db.leads.find(l => l.id === id);
      if (!lead) return notFound(res, `lead ${id} not found`);
      const body = await readBody(req);
      const allowed = ['name','email','source','probability','legalType','phone','message','conversaResumida'];
      allowed.forEach(k => { if (body[k] !== undefined) lead[k] = body[k]; });
      if (body.probability && !VALID_PROBS.includes(body.probability)) {
        return badRequest(res, `probability must be one of: ${VALID_PROBS.join(', ')}`);
      }
      lead.lastAction = now();
      broadcast('lead.updated', lead);
      return json(res, 200, lead);
    }

    if (method === 'DELETE') {
      const idx = db.leads.findIndex(l => l.id === id);
      if (idx === -1) return notFound(res, `lead ${id} not found`);
      const [removed] = db.leads.splice(idx, 1);
      broadcast('lead.deleted', { id });
      return json(res, 200, { id: removed.id, deleted: true });
    }
  }

  // PATCH /api/leads/:id/status
  const statusMatch = url.match(/^\/api\/leads\/([^/]+)\/status$/);
  if (statusMatch && method === 'PATCH') {
    const id = statusMatch[1];
    const lead = db.leads.find(l => l.id === id);
    if (!lead) return notFound(res, `lead ${id} not found`);
    const { status } = await readBody(req);
    if (!status) return badRequest(res, 'status is required');
    if (!VALID_STATUSES.includes(status)) {
      return badRequest(res, `status must be one of: ${VALID_STATUSES.join(', ')}`);
    }
    const from = lead.status;
    lead.status = status;
    lead.lastAction = now();
    broadcast('lead.status_changed', { id, from, to: status });
    return json(res, 200, lead);
  }

  // ── Activities ───────────────────────────────────────────────────────────

  // POST /api/activities
  if (method === 'POST' && url === '/api/activities') {
    const body = await readBody(req);
    if (!body.leadId) return badRequest(res, 'leadId is required');
    if (!body.type)   return badRequest(res, 'type is required');
    const lead = db.leads.find(l => l.id === body.leadId);
    const activity = {
      id: uid('a_'),
      type: body.type,
      leadId: body.leadId,
      leadName: lead ? lead.name : (body.leadName || ''),
      description: body.description || '',
      timestamp: body.timestamp || now(),
      createdAt: now(),
    };
    db.activities.unshift(activity);
    if (lead) { lead.lastAction = now(); }
    broadcast('activity.created', activity);
    return json(res, 201, activity);
  }

  // PATCH /api/activities/:id  |  DELETE /api/activities/:id
  const actMatch = url.match(/^\/api\/activities\/([^/]+)$/);
  if (actMatch) {
    const id = actMatch[1];

    if (method === 'PATCH') {
      const activity = db.activities.find(a => a.id === id);
      if (!activity) return notFound(res, `activity ${id} not found`);
      const body = await readBody(req);
      ['type','description','timestamp'].forEach(k => { if (body[k] !== undefined) activity[k] = body[k]; });
      broadcast('activity.updated', activity);
      return json(res, 200, activity);
    }

    if (method === 'DELETE') {
      const idx = db.activities.findIndex(a => a.id === id);
      if (idx === -1) return notFound(res, `activity ${id} not found`);
      db.activities.splice(idx, 1);
      broadcast('activity.deleted', { id });
      return json(res, 200, { id, deleted: true });
    }
  }

  // ── Calendar events ──────────────────────────────────────────────────────

  // POST /api/events
  if (method === 'POST' && url === '/api/events') {
    const body = await readBody(req);
    if (!body.title) return badRequest(res, 'title is required');
    if (!body.date)  return badRequest(res, 'date is required (YYYY-MM-DD)');
    const lead = body.leadId ? db.leads.find(l => l.id === body.leadId) : null;
    // Auto-remove previous event for the same lead (reagendamento)
    if (body.leadId) {
      const prev = db.events.findIndex(e => e.leadId === body.leadId);
      if (prev !== -1) {
        const removed = db.events.splice(prev, 1)[0];
        broadcast('event.deleted', { id: removed.id });
      }
    }
    const event = {
      id: uid('e_'),
      title: body.title,
      leadId: body.leadId || null,
      leadName: lead ? lead.name : (body.leadName || null),
      date: body.date,
      time: body.time || '09:00',
      notes: body.notes || null,
      createdAt: now(),
    };
    db.events.push(event);
    broadcast('event.created', event);
    return json(res, 201, event);
  }

  // GET /api/events
  if (method === 'GET' && url === '/api/events') {
    return json(res, 200, db.events);
  }

  // PATCH /api/events/:id  |  DELETE /api/events/:id
  const evtMatch = url.match(/^\/api\/events\/([^/]+)$/);
  if (evtMatch) {
    const id = evtMatch[1];

    if (method === 'PATCH') {
      const event = db.events.find(e => e.id === id);
      if (!event) return notFound(res, `event ${id} not found`);
      const body = await readBody(req);
      ['title','date','time','notes','leadId','leadName'].forEach(k => { if (body[k] !== undefined) event[k] = body[k]; });
      broadcast('event.updated', event);
      return json(res, 200, event);
    }

    if (method === 'DELETE') {
      const idx = db.events.findIndex(e => e.id === id);
      if (idx === -1) return notFound(res, `event ${id} not found`);
      db.events.splice(idx, 1);
      broadcast('event.deleted', { id });
      return json(res, 200, { id, deleted: true });
    }
  }

  // ── GET /api/activities  (bonus: list)
  if (method === 'GET' && url === '/api/activities') {
    return json(res, 200, db.activities);
  }

  return json(res, 404, { error: 'unknown api route' });
}

// ─── HTTP server ──────────────────────────────────────────────────────────────
const MIME = {
  '.html': 'text/html',
  '.css':  'text/css',
  '.js':   'application/javascript',
  '.json': 'application/json',
  '.svg':  'image/svg+xml',
  '.png':  'image/png',
  '.jpg':  'image/jpeg',
};

const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }

  if (req.url.startsWith('/api/')) {
    handleApi(req, res).catch(err => {
      console.error('[api error]', err.message);
      json(res, 400, { error: err.message });
    });
    return;
  }

  // Static files
  const rawUrl = req.url.split('?')[0];
  const filePath = path.join(__dirname, rawUrl === '/' ? 'index.html' : rawUrl);
  if (!path.resolve(filePath).startsWith(path.resolve(__dirname))) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    return res.end('403 Forbidden');
  }
  fs.readFile(filePath, (err, data) => {
    if (err) { res.writeHead(404); return res.end('404 Not Found'); }
    const ext = path.extname(filePath);
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'text/plain', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
});

server.listen(PORT, () => {
  console.log(`[http] http://localhost:${PORT}`);
  console.log('[api]  GET    /api/leads');
  console.log('[api]  POST   /api/leads');
  console.log('[api]  GET    /api/leads/:id');
  console.log('[api]  PATCH  /api/leads/:id');
  console.log('[api]  DELETE /api/leads/:id');
  console.log('[api]  PATCH  /api/leads/:id/status');
  console.log('[api]  GET    /api/activities');
  console.log('[api]  POST   /api/activities');
  console.log('[api]  PATCH  /api/activities/:id');
  console.log('[api]  DELETE /api/activities/:id');
  console.log('[api]  GET    /api/events');
  console.log('[api]  POST   /api/events');
  console.log('[api]  PATCH  /api/events/:id');
  console.log('[api]  DELETE /api/events/:id');
});

// ─── WebSocket server ─────────────────────────────────────────────────────────
wss = new WebSocketServer({ port: WS_PORT });
wss.on('connection', (ws) => {
  console.log('[ws] client connected');
  ws.send(JSON.stringify({ type: 'user.online', payload: { userId: 'system', name: 'System' } }));
});
console.log(`[ws] ws://localhost:${WS_PORT}`);
