import { useEffect, useState } from 'react';
import { useLeadsStore, fetchLeads, fetchMergeSuggestions } from '../store/leadsStore';
import LeadPanel from '../components/LeadPanel';

const KIND_ICON = {
  phone: '📞',
  email: '📧',
  instagram_psid: '📸',
  instagram_handle: '📸',
};

function timeAgo(iso) {
  if (!iso) return '';
  const d = new Date(iso.replace(' ', 'T') + 'Z');
  const s = Math.floor((Date.now() - d.getTime()) / 1000);
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}min`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}

function initials(name) {
  if (!name) return '?';
  return name.trim().split(/\s+/).slice(0, 2).map(w => w[0].toUpperCase()).join('');
}

const TEMP_COLOR = {
  quente: 'bg-rose-500',
  morno: 'bg-amber-400',
  frio: 'bg-sky-400',
};

export default function Leads() {
  const leads = useLeadsStore(s => s.leads);
  const mergeSuggestions = useLeadsStore(s => s.mergeSuggestions);
  const [selectedId, setSelectedId] = useState(null);
  const [search, setSearch] = useState('');

  useEffect(() => {
    fetchLeads();
    fetchMergeSuggestions();
  }, []);

  const filtered = leads.filter(l => {
    if (!search) return true;
    const q = search.toLowerCase();
    if ((l.name || '').toLowerCase().includes(q)) return true;
    return (l.identifiers || []).some(i => i.value.toLowerCase().includes(q));
  });

  // sort newest first
  const sorted = [...filtered].sort((a, b) => {
    const ta = new Date(a.updated_at || a.created_at).getTime();
    const tb = new Date(b.updated_at || b.created_at).getTime();
    return tb - ta;
  });

  const pendingMerges = mergeSuggestions.length;

  return (
    <div className="flex -m-6 h-screen min-h-0">
      {/* Left: lead list */}
      <div className="w-72 shrink-0 border-r border-ink-100 flex flex-col bg-white">
        <div className="p-3 border-b border-ink-100 space-y-2">
          <div className="flex items-center justify-between">
            <h1 className="text-base font-bold">Leads</h1>
            <span className="text-xs text-slate-500">{sorted.length}</span>
          </div>
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Buscar..."
            className="w-full text-sm border border-ink-200 rounded px-2 py-1.5 focus:outline-none focus:ring-1 focus:ring-accent-400"
          />
          {pendingMerges > 0 && (
            <div className="text-xs bg-amber-50 border border-amber-200 text-amber-800 px-2 py-1 rounded">
              ⚠️ {pendingMerges} sugestão(ões) de merge
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto">
          {sorted.length === 0 && (
            <div className="p-4 text-sm text-slate-400 text-center">
              {search ? 'Nenhum resultado' : 'Nenhum lead ainda'}
            </div>
          )}
          {sorted.map(l => {
            const isActive = l.id === selectedId;
            const identifier = (l.identifiers || [])[0];
            const dotColor = TEMP_COLOR[l.temperature] || 'bg-slate-300';

            return (
              <button
                key={l.id}
                onClick={() => setSelectedId(l.id)}
                className={`w-full text-left px-3 py-3 border-b border-ink-100 hover:bg-ink-50 transition-colors flex items-start gap-2.5 ${
                  isActive ? 'bg-accent-50 border-l-2 border-l-accent-500' : ''
                } ${l.__new ? 'animate-flash' : ''}`}
              >
                {/* Avatar */}
                <div className="relative shrink-0">
                  <div className={`size-9 rounded-full flex items-center justify-center text-xs font-bold text-white ${
                    l.temperature === 'quente' ? 'bg-rose-400' :
                    l.temperature === 'morno'  ? 'bg-amber-400' :
                    l.temperature === 'frio'   ? 'bg-sky-400'   : 'bg-slate-300'
                  }`}>
                    {initials(l.name)}
                  </div>
                  {l.temperature && (
                    <span className={`absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full border border-white ${dotColor}`} />
                  )}
                </div>

                {/* Info */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1">
                    <span className={`text-sm font-medium truncate ${isActive ? 'text-accent-700' : 'text-slate-800'}`}>
                      {l.name || <em className="text-slate-400 font-normal">(sem nome)</em>}
                    </span>
                    <span className="text-[10px] text-slate-400 shrink-0">{timeAgo(l.updated_at || l.created_at)}</span>
                  </div>
                  {identifier && (
                    <p className="text-xs text-slate-500 truncate mt-0.5">
                      {KIND_ICON[identifier.kind] || '·'} {identifier.value}
                    </p>
                  )}
                  <div className="flex items-center gap-1 mt-1">
                    {l.legal_type && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">{l.legal_type}</span>
                    )}
                    {l.eventCount > 1 && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-accent-100 text-accent-700">{l.eventCount} eventos</span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right: lead detail */}
      <div className="flex-1 overflow-y-auto bg-white">
        <LeadPanel leadId={selectedId} />
      </div>
    </div>
  );
}
