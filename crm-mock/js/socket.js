// WebSocket client — receives real leads broadcast by server.js
import { addLead, updateLead, changeLeadStatus, addActivity, addCalendarEvent, removeCalendarEvent, emit } from './store.js';

const WS_URL = 'ws://localhost:7004';
const indicator = document.getElementById('liveIndicator');

let socket = null;
let reconnectAttempts = 0;

export function connect() {
  socket = new WebSocket(WS_URL);
  socket.addEventListener('open', onOpen);
  socket.addEventListener('message', onMessage);
  socket.addEventListener('close', onClose);
  socket.addEventListener('error', () => { /* handled by onClose */ });
}

function onOpen() {
  reconnectAttempts = 0;
  setStatus(true);
  console.log('[ws] connected');
}

function onMessage(e) {
  try {
    const { type, payload } = JSON.parse(e.data);
    handleEvent(type, payload);
  } catch (err) {
    console.warn('[ws] bad payload', err);
  }
}

function onClose() {
  setStatus(false);
  reconnectAttempts++;
  const delay = Math.min(30000, 1000 * 2 ** reconnectAttempts);
  console.log(`[ws] disconnected — retry in ${delay}ms`);
  setTimeout(connect, delay);
}

function setStatus(connected) {
  if (!indicator) return;
  indicator.classList.toggle('disconnected', !connected);
  indicator.querySelector('.live-text').textContent = connected ? 'Live' : 'Reconnecting…';
}

function handleEvent(type, payload) {
  switch (type) {
    case 'lead.created':        addLead(payload); break;
    case 'lead.updated': {
      const { id, ...changes } = payload;
      updateLead(id, changes);
      break;
    }
    case 'lead.status_changed': changeLeadStatus(payload.id, payload.to); break;
    case 'activity.created':   addActivity(payload); break;
    case 'event.created':       addCalendarEvent(payload); break;
    case 'event.deleted':       removeCalendarEvent(payload.id); break;
    case 'metric.update':       emit('metrics:updated', payload); break;
    default: console.log('[ws] event', type, payload);
  }
}
