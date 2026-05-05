const STATUS_STYLE = {
  received:         'bg-slate-100 text-slate-700',
  filtered_noise:   'bg-rose-100 text-rose-700',
  classified:       'bg-indigo-100 text-indigo-700',
  responded:        'bg-sky-100 text-sky-700',
  activity_created: 'bg-violet-100 text-violet-700',
  sent_to_crm:      'bg-emerald-100 text-emerald-700',
  failed:           'bg-rose-100 text-rose-700',
};

const STATUS_LABEL = {
  received: 'Recebido',
  filtered_noise: 'Ruído',
  classified: 'Classificado',
  responded: 'Respondido',
  activity_created: 'Atividade criada',
  sent_to_crm: 'CRM',
  failed: 'Falhou',
};

export default function StatusBadge({ status }) {
  const cls = STATUS_STYLE[status] || 'bg-slate-100 text-slate-700';
  return <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${cls}`}>{STATUS_LABEL[status] || status}</span>;
}
