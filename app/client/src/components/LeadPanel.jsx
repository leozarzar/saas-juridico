import { useEffect, useState } from 'react';
import { fetchLeadDetail, acceptMerge, rejectMerge, removeLeadTag } from '../store/leadsStore';
import StatusBadge from './StatusBadge';
import TemperatureIndicator, { LegalTypeBadge } from './TemperatureIndicator';
import EventLog from './EventLog';

const KIND_LABEL = {
  phone: 'Telefone',
  email: 'Email',
  instagram_psid: 'Instagram (PSID)',
  instagram_handle: 'Instagram',
};

const SOURCE_ICON = {
  whatsapp: '💬',
  instagram: '📸',
  email: '📧',
  form: '📝',
  api: '🔌',
};

const CHANNEL_TABS = [
  { key: 'whatsapp',  label: 'WhatsApp', icon: '💬' },
  { key: 'instagram', label: 'Instagram', icon: '📸' },
  { key: 'email',     label: 'Email',     icon: '📧' },
];

function fmtTime(iso) {
  if (!iso) return '';
  return new Date(iso.replace(' ', 'T') + (iso.includes('Z') ? '' : 'Z')).toLocaleString('pt-BR');
}

function fmtShort(iso) {
  if (!iso) return '';
  return new Date(iso.replace(' ', 'T') + (iso.includes('Z') ? '' : 'Z')).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function Section({ title, defaultOpen = true, children, scrollable = false }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="border border-ink-100 rounded-lg overflow-hidden">
      <button
        onClick={() => setOpen(v => !v)}
        className="w-full flex items-center justify-between px-4 py-2.5 bg-ink-50 hover:bg-ink-100 transition-colors text-left"
      >
        <span className="text-sm font-semibold text-slate-700">{title}</span>
        <span className="text-slate-400 text-xs">{open ? '▲' : '▼'}</span>
      </button>
      {open && (
        <div className={`px-4 py-3 ${scrollable ? 'max-h-52 overflow-y-auto' : ''}`}>
          {children}
        </div>
      )}
    </section>
  );
}

function ConversationSection({ events = [], messages = [] }) {
  const availableChannels = CHANNEL_TABS.filter(ch =>
    events.some(e => e.source === ch.key)
  );

  const [activeTab, setActiveTab] = useState(() => availableChannels[0]?.key || null);

  useEffect(() => {
    if (availableChannels.length > 0 && !availableChannels.some(c => c.key === activeTab)) {
      setActiveTab(availableChannels[0].key);
    }
  }, [events.length]);

  if (availableChannels.length === 0) {
    return <p className="text-sm text-slate-400">Sem mensagens de canal.</p>;
  }

  const outbound = messages.filter(m => m.direction === 'outbound');

  function buildThread(channelKey) {
    const inbound = events
      .filter(e => e.source === channelKey && e.data?.content)
      .map(e => ({
        id: `ev-${e.id}`,
        direction: 'inbound',
        content: e.data.content,
        created_at: e.occurred_at,
        author: 'lead',
      }));

    return [...inbound, ...outbound].sort((a, b) => {
      const ta = new Date(a.created_at.replace(' ', 'T') + (a.created_at.includes('Z') ? '' : 'Z')).getTime();
      const tb = new Date(b.created_at.replace(' ', 'T') + (b.created_at.includes('Z') ? '' : 'Z')).getTime();
      return ta - tb;
    });
  }

  const thread = activeTab ? buildThread(activeTab) : [];

  return (
    <div>
      {availableChannels.length > 1 && (
        <div className="flex gap-1 mb-3">
          {availableChannels.map(ch => (
            <button
              key={ch.key}
              onClick={() => setActiveTab(ch.key)}
              className={`flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                activeTab === ch.key
                  ? 'bg-accent-500 text-white'
                  : 'bg-ink-100 text-slate-600 hover:bg-ink-200'
              }`}
            >
              <span>{ch.icon}</span> {ch.label}
            </button>
          ))}
        </div>
      )}
      <div className="border border-ink-100 rounded-lg max-h-56 overflow-y-auto p-3 space-y-3 bg-white">
        {thread.length === 0 ? (
          <p className="text-sm text-slate-400">Sem mensagens neste canal.</p>
        ) : (
          thread.map(m => {
            const isLead = m.direction === 'inbound';
            return (
              <div key={m.id} className={`flex ${isLead ? 'justify-start' : 'justify-end'}`}>
                <div className={`max-w-[78%] px-3 py-2 rounded-2xl text-sm ${
                  isLead
                    ? 'bg-ink-100 text-slate-800 rounded-bl-sm'
                    : 'bg-accent-500 text-white rounded-br-sm'
                }`}>
                  <div>{m.content}</div>
                  <div className={`text-[10px] mt-1 ${isLead ? 'text-slate-500' : 'text-white/70'}`}>
                    {m.author} · {fmtShort(m.created_at)}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

export default function LeadPanel({ leadId, onClose }) {
  const [data, setData] = useState(null);

  function reload() {
    if (!leadId) return;
    fetchLeadDetail(leadId).then(setData);
  }

  useEffect(() => {
    setData(null);
    reload();
  }, [leadId]);

  if (!leadId) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-slate-400 py-24">
        <p className="text-5xl mb-3">👤</p>
        <p className="text-sm">Selecione um lead para ver os detalhes</p>
      </div>
    );
  }

  if (!data) {
    return <div className="p-6 text-slate-400">Carregando...</div>;
  }

  async function onAcceptMerge(id) {
    await acceptMerge(id);
    reload();
  }

  async function onRejectMerge(id) {
    await rejectMerge(id);
    reload();
  }

  async function handleRemoveTag(tag) {
    await removeLeadTag(leadId, tag);
    reload();
  }

  return (
    <div className="p-5 space-y-4">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h2 className="text-xl font-bold">{data.lead.name || '(sem nome)'}</h2>
          <p className="text-sm text-slate-500">
            Lead #{data.lead.id} · {data.events?.length || 0} evento(s)
          </p>
        </div>
        {onClose && (
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700 text-2xl leading-none">×</button>
        )}
      </div>

      {/* Status badges */}
      <div className="flex items-center gap-2 flex-wrap">
        <StatusBadge status={data.lead.status} />
        <LegalTypeBadge type={data.lead.legal_type} />
        <TemperatureIndicator temperature={data.lead.temperature} />
        {data.lead.is_noise === 1 && (
          <span className="text-xs px-2 py-0.5 rounded-full bg-rose-100 text-rose-700">ruído: {data.lead.noise_reason}</span>
        )}
      </div>

      {/* Merge suggestions */}
      {data.mergeSuggestions?.length > 0 && (
        <div className="border border-amber-300 bg-amber-50 rounded-lg p-3">
          <h3 className="text-sm font-semibold mb-2 text-amber-900">⚠️ Sugestões de merge</h3>
          <ul className="space-y-2">
            {data.mergeSuggestions.map(s => {
              const otherId = s.lead_a_id === data.lead.id ? s.lead_b_id : s.lead_a_id;
              return (
                <li key={s.id} className="text-sm">
                  <div>
                    Possível merge com <strong>Lead #{otherId}</strong> ·{' '}
                    <span className="text-xs text-amber-800">
                      {s.reason === 'same_name' ? 'mesmo nome' : 'identificador em comum'}
                    </span>
                  </div>
                  <div className="flex gap-2 mt-1">
                    <button onClick={() => onAcceptMerge(s.id)} className="text-xs px-2 py-1 bg-emerald-600 text-white rounded hover:bg-emerald-700">Aceitar merge</button>
                    <button onClick={() => onRejectMerge(s.id)} className="text-xs px-2 py-1 bg-white border border-slate-300 rounded hover:bg-slate-50">Rejeitar</button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* 1. Tags */}
      <section>
        <h3 className="text-sm font-semibold mb-1.5 text-slate-700">Tags</h3>
        <div className="flex flex-wrap gap-1.5">
          {(data.lead.tags || []).length === 0 ? (
            <span className="text-xs text-slate-400">(nenhuma tag)</span>
          ) : (
            (data.lead.tags || []).map(tag => (
              <span
                key={tag}
                className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-medium ${
                  tag === 'IA'
                    ? 'bg-accent-100 text-accent-700 border border-accent-300'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {tag}
                <button
                  onClick={() => handleRemoveTag(tag)}
                  className="ml-0.5 hover:text-rose-600 transition-colors text-base leading-none"
                  title={`Remover tag ${tag}`}
                >×</button>
              </span>
            ))
          )}
        </div>
      </section>

      {/* 2. Identificadores */}
      <section>
        <h3 className="text-sm font-semibold mb-1.5 text-slate-700">Identificadores</h3>
        {data.identifiers?.length ? (
          <ul className="space-y-1 text-sm">
            {data.identifiers.map(id => (
              <li key={id.id} className="flex items-center gap-2">
                <span className="text-xs px-1.5 py-0.5 bg-ink-100 rounded text-slate-600">{KIND_LABEL[id.kind] || id.kind}</span>
                <span>{id.value}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-400">(nenhum identificador)</p>
        )}
      </section>

      {/* 3. Reasoning da IA */}
      {data.lead.classification_reasoning && (
        <section>
          <h3 className="text-sm font-semibold mb-1.5 text-slate-700">Reasoning da IA</h3>
          <p className="text-sm text-slate-600 italic">"{data.lead.classification_reasoning}"</p>
          {data.lead.classification_confidence != null && (
            <div className="mt-2">
              <div className="h-1.5 bg-ink-100 rounded">
                <div className="h-full bg-accent-500 rounded" style={{ width: `${(data.lead.classification_confidence * 100).toFixed(0)}%` }} />
              </div>
              <p className="text-xs text-slate-500 mt-1">Confiança: {(data.lead.classification_confidence * 100).toFixed(0)}%</p>
            </div>
          )}
        </section>
      )}

      {/* 4. Atividades */}
      {data.activities?.length > 0 && (
        <section>
          <h3 className="text-sm font-semibold mb-1.5 text-slate-700">Atividades</h3>
          <ul className="space-y-2">
            {data.activities.map(a => (
              <li key={a.id} className="p-3 bg-ink-50 rounded text-sm border border-ink-100">
                <div className="font-medium">{a.title}</div>
                <div className="text-xs text-slate-500 mt-1">prazo: {fmtTime(a.due_at)} · prioridade: {a.priority}</div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 5. Notas Internas da IA — shrinkable, default open */}
      {data.notes?.length > 0 && (
        <Section title="📝 Notas internas da IA" defaultOpen={true}>
          <ul className="space-y-1.5">
            {data.notes.map(n => (
              <li key={n.id} className="px-3 py-2 bg-amber-50 border border-amber-200 rounded text-sm text-amber-900 italic">
                {n.content}
                <span className="block text-[10px] text-amber-500 not-italic mt-0.5">{fmtTime(n.created_at)}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {/* 6. Conversas — shrinkable, default open, tabs por canal, scroll */}
      <Section title="Conversas" defaultOpen={true}>
        <ConversationSection events={data.events || []} messages={data.messages || []} />
      </Section>

      {/* 7. Eventos recebidos — shrinkable, default closed, scroll */}
      <Section title="Eventos recebidos" defaultOpen={false} scrollable>
        {data.events?.length ? (
          <ul className="space-y-2">
            {[...data.events].reverse().map(e => (
              <li key={e.id} className="border-l-2 border-accent-200 pl-3 py-1">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span>{SOURCE_ICON[e.source] || '·'}</span>
                  <span className="font-medium">{e.source}</span>
                  <span>· {fmtTime(e.occurred_at)}</span>
                </div>
                <p className="text-sm mt-0.5">{e.data?.content || <em className="text-slate-400">(sem conteúdo)</em>}</p>
                {e.data?.extracted && (
                  <div className="text-xs text-slate-500 mt-1">
                    IA extraiu: {[
                      ...(e.data.extracted.phones || []),
                      ...(e.data.extracted.emails || []),
                      ...(e.data.extracted.instagram_handles || []).map(h => '@' + h),
                    ].join(', ') || '(nada)'}
                  </div>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-400">(sem eventos)</p>
        )}
      </Section>

      {/* 8. Log do pipeline — shrinkable, default closed, scroll */}
      <Section title="Log do pipeline" defaultOpen={false} scrollable>
        <EventLog events={data.eventLogs || []} />
      </Section>
    </div>
  );
}
