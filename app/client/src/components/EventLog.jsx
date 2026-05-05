const STATUS_DOT = {
  started: 'bg-amber-400',
  success: 'bg-emerald-500',
  failed: 'bg-rose-500',
  skipped: 'bg-slate-300',
};

export default function EventLog({ events }) {
  if (!events?.length) return <p className="text-sm text-slate-400">Sem eventos.</p>;
  return (
    <ul className="space-y-1.5">
      {events.map(e => (
        <li key={e.id} className="flex items-start gap-2 text-xs">
          <span className={`mt-1 size-2 rounded-full ${STATUS_DOT[e.status] || 'bg-slate-300'}`} />
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <span className="font-medium">{e.step}</span>
              <span className="text-slate-500">{e.status}</span>
              <span className="text-slate-400 ml-auto">
                {new Date(e.created_at.replace(' ', 'T') + 'Z').toLocaleTimeString('pt-BR')}
              </span>
            </div>
            {e.detail && <pre className="text-[10px] text-slate-500 whitespace-pre-wrap mt-0.5">{e.detail}</pre>}
          </div>
        </li>
      ))}
    </ul>
  );
}
