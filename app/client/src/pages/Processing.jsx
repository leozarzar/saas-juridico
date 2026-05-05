import { useEffect, useState } from 'react';
import { useLeadsStore, fetchLeads } from '../store/leadsStore';
import TemperatureIndicator, { LegalTypeBadge } from '../components/TemperatureIndicator';
import LeadDrawer from '../components/LeadDrawer';

export default function Processing() {
  const leads = useLeadsStore(s => s.leads);
  const [temp, setTemp] = useState('');
  const [type, setType] = useState('');
  const [openId, setOpenId] = useState(null);

  useEffect(() => { fetchLeads(); }, []);

  const classified = leads.filter(l => l.legal_type || l.temperature);
  const filtered = classified.filter(l => (!temp || l.temperature === temp) && (!type || l.legal_type === type));

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Processamento</h1>

      <div className="flex gap-2">
        <select value={temp} onChange={e => setTemp(e.target.value)} className="text-sm border border-ink-200 rounded px-2 py-1 bg-white">
          <option value="">Todas temperaturas</option>
          <option value="quente">Quente</option>
          <option value="morno">Morno</option>
          <option value="frio">Frio</option>
        </select>
        <select value={type} onChange={e => setType(e.target.value)} className="text-sm border border-ink-200 rounded px-2 py-1 bg-white">
          <option value="">Todos os tipos</option>
          {['trabalhista','civil','criminal','tributario','consumidor','familia','previdenciario','outro'].map(t =>
            <option key={t} value={t}>{t}</option>
          )}
        </select>
      </div>

      <div className="space-y-2">
        {filtered.map(l => (
          <div key={l.id} onClick={() => setOpenId(l.id)} className="p-4 bg-white rounded-lg border border-ink-100 cursor-pointer hover:border-accent-500">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-semibold">{l.name || '(sem nome)'}</div>
                <div className="text-xs text-slate-500">{l.identifiers?.[0]?.value || `Lead #${l.id}`}</div>
              </div>
              <div className="flex gap-2 items-center">
                <LegalTypeBadge type={l.legal_type} />
                <TemperatureIndicator temperature={l.temperature} />
              </div>
            </div>
            {l.classification_reasoning && (
              <p className="text-sm italic text-slate-600 mt-2">"{l.classification_reasoning}"</p>
            )}
            {l.classification_confidence != null && (
              <div className="mt-2">
                <div className="h-1.5 bg-ink-100 rounded">
                  <div className="h-full bg-accent-500 rounded" style={{ width: `${(l.classification_confidence * 100).toFixed(0)}%` }} />
                </div>
                <p className="text-xs text-slate-500 mt-1">Confiança: {(l.classification_confidence * 100).toFixed(0)}%</p>
              </div>
            )}
          </div>
        ))}
      </div>
      <LeadDrawer leadId={openId} onClose={() => setOpenId(null)} />
    </div>
  );
}
