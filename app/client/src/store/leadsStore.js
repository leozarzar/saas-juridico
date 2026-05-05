import { create } from 'zustand';

export const useLeadsStore = create((set, get) => ({
  leads: [],
  leadsById: {},
  events: [],
  activities: [],
  mergeSuggestions: [],
  wsConnected: false,

  setLeads(rows) {
    const byId = {};
    rows.forEach(l => { byId[l.id] = l; });
    set({ leads: rows, leadsById: byId });
  },

  upsertLead(lead, extras = {}) {
    if (!lead || !lead.id) return;
    const merged = { ...lead, ...extras };
    const byId = { ...get().leadsById, [lead.id]: merged };
    const existing = get().leads.find(l => l.id === lead.id);
    const leads = existing
      ? get().leads.map(l => l.id === lead.id ? { ...l, ...merged } : l)
      : [{ ...merged, __new: true }, ...get().leads];
    set({ leads, leadsById: byId });
    if (!existing) {
      setTimeout(() => {
        const ls = get().leads.map(l => l.id === lead.id ? { ...l, __new: false } : l);
        set({ leads: ls });
      }, 2200);
    }
  },

  removeLead(id) {
    const leads = get().leads.filter(l => l.id !== id);
    const byId = { ...get().leadsById };
    delete byId[id];
    set({ leads, leadsById: byId });
  },

  pushEvent(evt) {
    set({ events: [{ ...evt, at: new Date().toISOString() }, ...get().events].slice(0, 200) });
  },

  setActivities(rows) { set({ activities: rows }); },
  pushActivity(a) { set({ activities: [a, ...get().activities] }); },

  setMergeSuggestions(rows) { set({ mergeSuggestions: rows }); },
  pushMergeSuggestion(s) {
    if (get().mergeSuggestions.some(x => x.id === s.id)) return;
    set({ mergeSuggestions: [s, ...get().mergeSuggestions] });
  },
  removeMergeSuggestion(id) {
    set({ mergeSuggestions: get().mergeSuggestions.filter(s => s.id !== id) });
  },

  setWsConnected(v) { set({ wsConnected: v }); },

  updateLeadTags(leadId, tags) {
    const byId = { ...get().leadsById };
    if (byId[leadId]) byId[leadId] = { ...byId[leadId], tags };
    const leads = get().leads.map(l => l.id === leadId ? { ...l, tags } : l);
    set({ leads, leadsById: byId });
  },
}));

export async function fetchLeads() {
  const res = await fetch('/api/leads?limit=100');
  const data = await res.json();
  useLeadsStore.getState().setLeads(data.rows || []);
}

export async function fetchLeadDetail(id) {
  const res = await fetch(`/api/leads/${id}`);
  return res.json();
}

export async function fetchActivities() {
  const res = await fetch('/api/activities');
  const data = await res.json();
  useLeadsStore.getState().setActivities(data.activities || []);
}

export async function fetchStats() {
  const res = await fetch('/api/leads/stats/summary');
  return res.json();
}

export async function fetchMergeSuggestions() {
  const res = await fetch('/api/merge-suggestions?status=pending');
  const data = await res.json();
  useLeadsStore.getState().setMergeSuggestions(data.suggestions || []);
  return data.suggestions || [];
}

export async function acceptMerge(id) {
  const res = await fetch(`/api/merge-suggestions/${id}/accept`, { method: 'POST' });
  return res.json();
}

export async function rejectMerge(id) {
  const res = await fetch(`/api/merge-suggestions/${id}/reject`, { method: 'POST' });
  return res.json();
}

export async function addLeadTag(leadId, tag) {
  const res = await fetch(`/api/leads/${leadId}/tags`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tag }),
  });
  const data = await res.json();
  if (data.ok) useLeadsStore.getState().updateLeadTags(leadId, data.tags);
  return data;
}

export async function removeLeadTag(leadId, tag) {
  const res = await fetch(`/api/leads/${leadId}/tags/${encodeURIComponent(tag)}`, { method: 'DELETE' });
  const data = await res.json();
  if (data.ok) useLeadsStore.getState().updateLeadTags(leadId, data.tags);
  return data;
}
