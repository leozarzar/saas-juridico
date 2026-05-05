function formatTime(created_at) {
  return new Date(created_at.replace(' ', 'T') + 'Z').toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

export default function ConversationTimeline({ messages }) {
  if (!messages?.length) return <p className="text-sm text-slate-400">Sem mensagens.</p>;
  return (
    <div className="space-y-3">
      {messages.map(m => {
        const isLead = m.direction === 'inbound';
        return (
          <div key={m.id} className={`flex ${isLead ? 'justify-start' : 'justify-end'}`}>
            <div className={`max-w-[75%] px-3 py-2 rounded-2xl text-sm ${isLead ? 'bg-ink-100 text-slate-800 rounded-bl-sm' : 'bg-accent-500 text-white rounded-br-sm'}`}>
              <div>{m.content}</div>
              <div className={`text-[10px] mt-1 ${isLead ? 'text-slate-500' : 'text-white/70'}`}>
                {m.author} · {formatTime(m.created_at)}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
