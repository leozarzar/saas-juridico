import { WebSocketServer } from 'ws';

let wss = null;

export function attachWebSocket(server) {
  wss = new WebSocketServer({ server, path: '/ws' });
  wss.on('connection', (ws) => {
    ws.send(JSON.stringify({ type: 'connection.ready', payload: { at: new Date().toISOString() } }));
  });
  return wss;
}

export function broadcast(type, payload) {
  if (!wss) return;
  const data = JSON.stringify({ type, payload });
  wss.clients.forEach(c => { if (c.readyState === 1) c.send(data); });
}
