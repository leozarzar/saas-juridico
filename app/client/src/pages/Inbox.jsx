import { useLeadsStore } from '../store/leadsStore';

const EVENT_META = {
  'lead.received':            { icon: '📥', label: 'Lead recebido',        color: 'bg-emerald-50 border-emerald-200' },
  'lead.event_added':         { icon: '💬', label: 'Novo evento',           color: 'bg-sky-50 border-sky-200' },
  'lead.classified':          { icon: '🤖', label: 'Classificado',          color: 'bg-indigo-50 border-indigo-200' },
  'lead.noise_filtered':      { icon: '🔇', label: 'Ruído filtrado',        color: 'bg-rose-50 border-rose-200' },
  'lead.event_repeated':      { icon: '🔄', label: 'Evento repetido',       color: 'bg-slate-50 border-slate-200' },
  'lead.sent_to_crm':         { icon: '📤', label: 'Enviado ao CRM',        color: 'bg-violet-50 border-violet-200' },
  'lead.merged':              { icon: '🔗', label: 'Merge realizado',       color: 'bg-amber-50 border-amber-200' },
  'lead.merge_suggested':     { icon: '⚠️', label: 'Sugestão de merge',     color: 'bg-amber-50 border-amber-200' },
  'lead.transferred_to_human':{ icon: '👤', label: 'Transferido p/ humano', color: 'bg-slate-50 border-slate-200' },
  'lead.updated':             { icon: '✏️', label: 'Lead atualizado',       color: 'bg-slate-50 border-slate-200' },
  'activity.created':         { icon: '📋', label: 'Atividade criada',      color: 'bg-violet-50 border-violet-200' },
  'message.created':          { icon: '💬', label: 'Mensagem enviada',      color: 'bg-sky-50 border-sky-200' },
};

const PIPELINE_STEPS = [
  { key: 'received',        label: 'Recebido' },
  { key: 'noise_check',     label: 'Ruído' },
  { key: 'classify',        label: 'Classificado' },
  { key: 'respond',         label: 'Respondido' },
  { key: 'create_activity', label: 'Atividade' },
  { key: 'send_crm',        label: 'CRM' },
];

const STEP_ORDER = { received: 0, noise_check: 1, classify: 2, respond: 3, create_activity: 4, send_crm: 5 };
const STATUS_IDX = {
  received: 0,
  filtered_noise: 1,
  classified: 2,
  responded: 3,
  activity_created: 4,
  sent_to_crm: 5,
};

function stepState(status, stepKey) {
  if (status === 'filtered_noise') {
    if (stepKey === 'received') return 'done';
    if (stepKey === 'noise_check') return 'filtered';
    return 'skipped';
  }
  const leadIdx = STATUS_IDX[status] ?? 0;
  const stepIdx = STEP_ORDER[stepKey];
  if (stepKey === 'noise_check') return stepIdx <= leadIdx ? 'passed' : 'pending';
  return stepIdx <= leadIdx ? 'done' : 'pending';
}

const STATE_CLS = {
  done:    'bg-emerald-500 text-white',
  passed:  'bg-emerald-200 text-emerald-800',
  filtered:'bg-rose-500 text-white',
  skipped: 'bg-slate-100 text-slate-300',
  pending: 'bg-slate-100 text-slate-400',
};

function MiniPipeline({ status }) {
  if (!status) return null;
  return (
    <div className="flex items-center gap-0.5 flex-wrap mt-2">
      {PIPELINE_STEPS.map((step, i) => {
        const state = stepState(status, step.key);
        return (
          <span key={step.key} className="flex items-center gap-0.5">
            <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${STATE_CLS[state]}`}>
              {step.label}
            </span>
            {i < PIPELINE_STEPS.length - 1 && (
              <span className="text-slate-300 text-[10px]">›</span>
            )}
          </span>
        );
      })}
    </div>
  );
}

function timeAgo(iso) {
  if (!iso) return '';
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return `${s}s atrás`;
  if (s < 3600) return `${Math.floor(s / 60)}min atrás`;
  if (s < 86400) return `${Math.floor(s / 3600)}h atrás`;
  return `${Math.floor(s / 86400)}d atrás`;
}

export default function Inbox() {
  const events = useLeadsStore(s => s.events);

  if (events.length === 0) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold">Inbox</h1>
        <div className="flex flex-col items-center justify-center py-32 text-slate-400">
          <p className="text-5xl mb-4">📥</p>
          <p className="text-sm">Aguardando eventos em tempo real...</p>
          <p className="text-xs mt-1 text-slate-300">Os eventos aparecerão aqui conforme chegarem</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Inbox</h1>
        <span className="text-xs text-slate-500 bg-slate-100 px-2 py-1 rounded-full">
          {events.length} evento{events.length !== 1 ? 's' : ''} nesta sessão
        </span>
      </div>

      <div className="space-y-2">
        {events.map((evt, idx) => {
          const meta = EVENT_META[evt.type] || { icon: '·', label: evt.type, color: 'bg-white border-ink-100' };
          const lead = evt.payload?.lead;
          const leadName = lead?.name || null;
          const leadId = lead?.id ?? evt.payload?.absorbedId ?? null;
          const identifier = evt.payload?.identifiers?.[0]?.value || null;

          return (
            <div key={idx} className={`flex gap-3 p-3 border rounded-lg ${meta.color}`}>
              <div className="text-lg leading-none mt-0.5 shrink-0">{meta.icon}</div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-800">{meta.label}</span>
                  <span className="text-xs text-slate-400 shrink-0">{timeAgo(evt.at)}</span>
                </div>
                {leadName && (
                  <p className="text-sm text-slate-700 mt-0.5 truncate font-medium">{leadName}</p>
                )}
                <div className="flex items-center gap-2 mt-0.5">
                  {leadId && <span className="text-xs text-slate-400">Lead #{leadId}</span>}
                  {identifier && <span className="text-xs text-slate-400">· {identifier}</span>}
                </div>
                {lead?.status && <MiniPipeline status={lead.status} />}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

