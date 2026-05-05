import StatusBadge from './StatusBadge';
import TemperatureIndicator, { LegalTypeBadge } from './TemperatureIndicator';

function timeAgo(iso) {
  if (!iso) return '';
  const d = new Date(iso.replace(' ', 'T') + 'Z');
  const s = Math.floor((Date.now() - d.getTime()) / 1000);
  if (s < 60) return `há ${s}s`;
  if (s < 3600) return `há ${Math.floor(s/60)}min`;
  if (s < 86400) return `há ${Math.floor(s/3600)}h`;
  return `há ${Math.floor(s/86400)}d`;
}

const KIND_ICON = {
  phone: '📞',
  email: '📧',
  instagram_psid: '📸',
  instagram_handle: '📸',
};

function preview(identifiers = []) {
  return identifiers.slice(0, 2).map(i => `${KIND_ICON[i.kind] || '·'} ${i.value}`).join(' · ');
}

export default function LeadCard({ lead, onClick }) {
  const identifiers = lead.identifiers || [];
  return (
    <div
      onClick={onClick}
      className={`p-4 bg-white rounded-lg border border-ink-100 cursor-pointer hover:border-accent-500 transition-colors ${lead.__new ? 'animate-flash' : ''}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <h3 className="font-semibold truncate">{lead.name || <em className="text-slate-400">(sem nome)</em>}</h3>
            {lead.eventCount > 1 && (
              <span className="text-xs px-1.5 py-0.5 rounded bg-accent-100 text-accent-700">{lead.eventCount} eventos</span>
            )}
          </div>
          {identifiers.length > 0 && (
            <p className="text-xs text-slate-500 mb-1">{preview(identifiers)}</p>
          )}
        </div>
        <div className="flex flex-col items-end gap-1 shrink-0">
          <StatusBadge status={lead.status} />
          <span className="text-xs text-slate-400">{timeAgo(lead.updated_at || lead.created_at)}</span>
        </div>
      </div>
      <div className="flex items-center gap-2 mt-3 flex-wrap">
        <LegalTypeBadge type={lead.legal_type} />
        <TemperatureIndicator temperature={lead.temperature} />
        {(lead.tags || []).map(tag => (
          <span
            key={tag}
            className={`text-xs px-2 py-0.5 rounded-full font-medium ${
              tag === 'IA'
                ? 'bg-accent-100 text-accent-700 border border-accent-300'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            {tag}
          </span>
        ))}
      </div>
    </div>
  );
}
