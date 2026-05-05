import { useEffect, useState } from 'react';
import { useLeadsStore, fetchLeads, fetchStats } from '../store/leadsStore';
import LeadDrawer from '../components/LeadDrawer';

const STEPS = ['received','noise_check','classify','respond','create_activity','send_crm'];
const LABEL = {
  received: 'Recebido',
  noise_check: 'Filtrado',
  classify: 'Classificado',
  respond: 'Respondido',
  create_activity: 'Atividade',
  send_crm: 'CRM',
};

function statusForStep(lead, step) {
  const order = ['received','filtered_noise','classified','responded','activity_created','sent_to_crm'];
  const stepOrder = { received: 0, noise_check: 1, classify: 2, respond: 3, create_activity: 4, send_crm: 5 };
  const leadIdx = order.indexOf(lead.status === 'failed' ? 'received' : lead.status);
  const stepIdx = stepOrder[step];

  if (lead.status === 'filtered_noise' && step === 'noise_check') return 'filtered';
  if (lead.status === 'filtered_noise' && stepIdx > 1) return 'skipped';
  if (lead.status === 'failed') return stepIdx <= leadIdx ? 'success' : 'failed';
  if (stepIdx <= leadIdx) return 'success';
  if (stepIdx === leadIdx + 1) return 'pending';
  return 'pending';
}

const COLOR = {
  success: 'bg-emerald-500 text-white',
  filtered: 'bg-rose-500 text-white',
  failed: 'bg-rose-500 text-white',
  pending: 'bg-ink-100 text-slate-400',
  skipped: 'bg-ink-100 text-slate-300 line-through',
};

export default function FlowStatus() {
  const leads = useLeadsStore(s => s.leads);
  const [stats, setStats] = useState(null);
  const [openId, setOpenId] = useState(null);

  useEffect(() => {
    fetchLeads();
    fetchStats().then(setStats);
    const t = setInterval(() => fetchStats().then(setStats), 5000);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Status do fluxo</h1>

      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Kpi label="Leads hoje" value={stats.today} />
          <Kpi label="Ruído filtrado" value={stats.today ? `${Math.round((stats.noise / stats.today) * 100)}%` : '0%'} />
          <Kpi label="Quentes" value={stats.temperatures.find(t => t.temperature === 'quente')?.c || 0} accent="rose" />
          <Kpi label="Distribuição" value={stats.temperatures.map(t => `${t.temperature}: ${t.c}`).join(' · ') || '—'} small />
        </div>
      )}

      <div className="bg-white rounded-lg border border-ink-100 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-ink-50 text-left">
            <tr>
              <th className="p-3">Lead</th>
              <th className="p-3">Pipeline</th>
              <th className="p-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {leads.map(l => (
              <tr key={l.id} onClick={() => setOpenId(l.id)} className="border-t border-ink-100 cursor-pointer hover:bg-ink-50">
                <td className="p-3">
                  <div className="font-medium">{l.name || '(sem nome)'}</div>
                  <div className="text-xs text-slate-500">{l.identifiers?.[0]?.value || `Lead #${l.id}`}</div>
                </td>
                <td className="p-3">
                  <div className="flex items-center gap-1 flex-wrap">
                    {STEPS.map((s, i) => {
                      const st = statusForStep(l, s);
                      return (
                        <span key={s} className="flex items-center gap-1">
                          <span className={`px-2 py-0.5 rounded text-xs font-medium ${COLOR[st] || COLOR.pending}`}>{LABEL[s]}</span>
                          {i < STEPS.length - 1 && <span className="text-slate-300">—</span>}
                        </span>
                      );
                    })}
                  </div>
                </td>
                <td className="p-3 text-xs text-slate-500">{l.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <LeadDrawer leadId={openId} onClose={() => setOpenId(null)} />
    </div>
  );
}

function Kpi({ label, value, small }) {
  return (
    <div className="bg-white rounded-lg border border-ink-100 p-4">
      <div className="text-xs text-slate-500">{label}</div>
      <div className={`font-bold mt-1 ${small ? 'text-sm' : 'text-2xl'}`}>{value}</div>
    </div>
  );
}
