const MAP = {
  quente: { icon: '🔥', label: 'Quente', cls: 'bg-rose-100 text-rose-700 border-rose-200' },
  morno:  { icon: '🌡️', label: 'Morno',  cls: 'bg-amber-100 text-amber-800 border-amber-200' },
  frio:   { icon: '❄️', label: 'Frio',   cls: 'bg-sky-100 text-sky-700 border-sky-200' },
};

export default function TemperatureIndicator({ temperature }) {
  if (!temperature) return <span className="text-slate-400 text-xs">—</span>;
  const m = MAP[temperature] || MAP.morno;
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border ${m.cls}`}>
      <span>{m.icon}</span> {m.label}
    </span>
  );
}

export function LegalTypeBadge({ type }) {
  if (!type) return null;
  const COLOR = {
    trabalhista: 'bg-blue-100 text-blue-800',
    civil: 'bg-emerald-100 text-emerald-800',
    criminal: 'bg-red-100 text-red-800',
    tributario: 'bg-purple-100 text-purple-800',
    consumidor: 'bg-orange-100 text-orange-800',
    familia: 'bg-pink-100 text-pink-800',
    previdenciario: 'bg-teal-100 text-teal-800',
    outro: 'bg-slate-100 text-slate-700',
  };
  return <span className={`inline-flex px-2 py-0.5 rounded text-xs font-medium ${COLOR[type] || COLOR.outro}`}>{type}</span>;
}
