import { useEffect } from 'react';
import { useLeadsStore } from '../store/leadsStore';

export function useWebSocket() {
  const {
    upsertLead, pushEvent, pushActivity, setWsConnected,
    pushMergeSuggestion, removeMergeSuggestion, removeLead, updateLeadTags,
  } = useLeadsStore();

  useEffect(() => {
    let ws;
    let reconnectTimer;
    let attempts = 0;

    function connect() {
      const proto = location.protocol === 'https:' ? 'wss' : 'ws';
      ws = new WebSocket(`${proto}://${location.host}/ws`);

      ws.onopen = () => { attempts = 0; setWsConnected(true); };
      ws.onclose = () => {
        setWsConnected(false);
        attempts++;
        const delay = Math.min(15000, 1000 * 2 ** attempts);
        reconnectTimer = setTimeout(connect, delay);
      };
      ws.onerror = () => { /* let onclose handle reconnect */ };

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          pushEvent(msg);
          switch (msg.type) {
            case 'lead.received':
            case 'lead.classified':
            case 'lead.noise_filtered':
            case 'lead.sent_to_crm':
              if (msg.payload?.lead) {
                upsertLead(msg.payload.lead, {
                  identifiers: msg.payload.identifiers,
                });
              }
              break;
            case 'lead.event_added':
              if (msg.payload?.lead) {
                upsertLead(msg.payload.lead, {
                  identifiers: msg.payload.identifiers,
                });
              }
              break;
            case 'activity.created':
              if (msg.payload?.activity) pushActivity(msg.payload.activity);
              break;
            case 'lead.merge_suggested':
              if (msg.payload?.suggestion) pushMergeSuggestion(msg.payload.suggestion);
              break;
            case 'lead.merged':
              if (msg.payload?.suggestion) removeMergeSuggestion(msg.payload.suggestion.id);
              if (msg.payload?.absorbedId) removeLead(msg.payload.absorbedId);
              break;
            case 'lead.updated':
            case 'lead.transferred_to_human':
              if (msg.payload?.lead) upsertLead(msg.payload.lead);
              if (msg.payload?.leadId && msg.payload?.lead?.tags) {
                updateLeadTags(msg.payload.leadId, msg.payload.lead.tags);
              }
              break;
            case 'activity.updated':
              // refresh activities handled by drawer reload
              break;
            default:
              break;
          }
        } catch {}
      };
    }

    connect();
    return () => {
      clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, []);
}
