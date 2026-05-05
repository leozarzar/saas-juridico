// Minimal WebSocket server emitting fake CRM events
// Run: npm install ws && node server/ws-server.js

const { WebSocketServer } = require('ws');

const PORT = 8080;
const wss  = new WebSocketServer({ port: PORT });

const FIRST = ['Alice','Bob','Carlos','Diana','Eduardo','Helena','Igor','Julia'];
const LAST  = ['Silva','Santos','Oliveira','Costa','Pereira','Lima'];
const SOURCES  = ['ORGANIC','SB2024','AFF20','DTJ25','SUMMER2'];
const STATUSES = ['novo_lead','em_contato','reuniao_marcada','em_analise','proposta_enviada','contratado','em_execucao','encerrado'];
const TYPES    = ['call','email','meeting','note'];

const rand    = (a) => a[Math.floor(Math.random() * a.length)];
const randInt = (lo, hi) => Math.floor(Math.random() * (hi - lo + 1)) + lo;
const randId  = (p='id') => `${p}_${Math.random().toString(36).slice(2, 10)}`;

function makeSpark() {
  const arr = []; let v = 50;
  for (let i = 0; i < 12; i++) {
    v = Math.max(5, Math.min(95, v + randInt(-15, 15)));
    arr.push(v);
  }
  return arr;
}

function makeLead() {
  const name = `${rand(FIRST)} ${rand(LAST)}`;
  return {
    id: randId('l'),
    name,
    email: name.toLowerCase().replace(/\s/g, '.') + '@acme.com',
    source: rand(SOURCES),
    status: 'novo_lead',
    size: randInt(5, 2500) * 1000,
    interest: makeSpark(),
    probability: rand(['low','mid','high']),
    lastAction: new Date().toISOString(),
    createdAt: new Date().toISOString(),
  };
}

function broadcast(msg) {
  const data = JSON.stringify(msg);
  wss.clients.forEach(c => { if (c.readyState === 1) c.send(data); });
}

console.log(`[ws-server] listening on ws://localhost:${PORT}`);

wss.on('connection', (ws) => {
  console.log('[ws-server] client connected');
  ws.send(JSON.stringify({ type: 'user.online', payload: { userId: 'system', name: 'System' } }));
});

setInterval(() => {
  const roll = Math.random();
  if (roll < 0.4) {
    broadcast({ type: 'lead.created', payload: makeLead() });
  } else if (roll < 0.75) {
    broadcast({
      type: 'lead.status_changed',
      payload: { id: randId('l'), from: rand(STATUSES), to: rand(STATUSES) },
    });
  } else {
    const name = `${rand(FIRST)} ${rand(LAST)}`;
    const type = rand(TYPES);
    broadcast({
      type: 'activity.new',
      payload: {
        id: randId('a'),
        type,
        leadId: randId('l'),
        leadName: name,
        description: `${type === 'call' ? 'Call with' : type === 'email' ? 'Email to' : type === 'meeting' ? 'Meeting with' : 'Note about'} ${name}`,
        timestamp: new Date().toISOString(),
      },
    });
  }
}, randInt(5000, 12000));
