// Tiny pub/sub store
import { calendarEvents } from './mockData.js';

const state = {
  leads: [],
  activities: [],
  deals: [],
  calendarEvents: [...calendarEvents],
  inboxMessages: [],
  selectedLeadIds: new Set(),
  metrics: {
    totalLeads:  { value: 0, delta: 0 },
    revenue:     { value: 0, delta: 0 },
    closedDeals: { value: 0, delta: 0 },
    avgDealSize: { value: 0, delta: 0 },
  },
};

const listeners = new Map(); // event -> Set<fn>

export function subscribe(event, fn) {
  if (!listeners.has(event)) listeners.set(event, new Set());
  listeners.get(event).add(fn);
  return () => listeners.get(event).delete(fn);
}

export function emit(event, payload) {
  if (listeners.has(event)) {
    listeners.get(event).forEach(fn => fn(payload));
  }
  if (listeners.has('*')) {
    listeners.get('*').forEach(fn => fn({ event, payload }));
  }
}

export function getState() { return state; }

// Mutators
export function addLead(lead) {
  lead.__new = true;
  state.leads.unshift(lead);
  state.metrics.totalLeads.value = state.leads.length;
  emit('lead:created', lead);
  emit('metrics:updated', state.metrics);
  setTimeout(() => { lead.__new = false; }, 2200);
}

export function updateLead(id, changes) {
  const lead = state.leads.find(l => l.id === id);
  if (!lead) return;
  Object.assign(lead, changes);
  emit('lead:updated', { id, changes, lead });
}

export function changeLeadStatus(id, to) {
  const lead = state.leads.find(l => l.id === id);
  if (!lead) return;
  const from = lead.status;
  lead.status = to;
  emit('lead:status_changed', { id, from, to, lead });
}

export function addActivity(activity) {
  state.activities.unshift(activity);
  emit('activity:new', activity);
}

export function toggleSelection(id) {
  if (state.selectedLeadIds.has(id)) state.selectedLeadIds.delete(id);
  else state.selectedLeadIds.add(id);
  emit('selection:changed', state.selectedLeadIds);
}

export function clearSelection() {
  state.selectedLeadIds.clear();
  emit('selection:changed', state.selectedLeadIds);
}

export function addCalendarEvent(event) {
  state.calendarEvents.push(event);
  emit('calendar:event_added', event);
}

export function removeCalendarEvent(id) {
  state.calendarEvents = state.calendarEvents.filter(e => e.id !== id);
  emit('calendar:event_removed', { id });
}

export function deleteLeads(ids) {
  state.leads = state.leads.filter(l => !ids.includes(l.id));
  state.metrics.totalLeads.value = state.leads.length;
  emit('leads:deleted', ids);
  emit('metrics:updated', state.metrics);
}
