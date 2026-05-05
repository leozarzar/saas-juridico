import { useState } from 'react';
import { useLeadsStore } from '../store/leadsStore';
import LeadDrawer from '../components/LeadDrawer';

const ICONS = {
  'message.created': '💬',
  'activity.created': '📌',
  'lead.sent_to_crm': '📤',
  'lead.classified': '🤖',
  'lead.noise_filtered': '🚫',
};

export default function Automations() {
  const events = useLeadsStore(s => s.events);
  const leadsById = useLeadsStore(s => s.leadsById);
  const [openId, setOpenId] = useState(null);

  const filtered = events.filter(e => ICONS[e.type]);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Automações executadas</h1>
      <p className="text-sm text-slate-500">{filtered.length} ações registradas (sessão atual)</p>

      <ul className="space-y-2">
        {filtered.map((e, i) => {
          const leadId = e.payload?.leadId || e.payload?.lead?.id || e.payload?.activity?.lead_id;
          const lead = leadId ? leadsById[leadId] : null;
          return (
            <li
              key={i}
              onClick={() => leadId && setOpenId(leadId)}
              className="p-3 bg-white rounded-lg border border-ink-100 flex items-start gap-3 cursor-pointer hover:border-accent-500"
            >
              <span className="text-xl">{ICONS[e.type]}</span>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium">{e.type}</div>
                <div className="text-sm text-slate-600 truncate">
                  {e.payload?.message?.content || e.payload?.activity?.title || e.payload?.reason || (lead && `Lead: ${lead.name}`) || JSON.stringify(e.payload).slice(0, 100)}
                </div>
              </div>
              <span className="text-xs text-slate-400 shrink-0">{new Date(e.at).toLocaleTimeString('pt-BR')}</span>
            </li>
          );
        })}
      </ul>

      <LeadDrawer leadId={openId} onClose={() => setOpenId(null)} />
    </div>
  );
}
