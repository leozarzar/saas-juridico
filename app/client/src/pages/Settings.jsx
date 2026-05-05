import { useState, useEffect } from 'react';

function Toast({ msg, type }) {
  if (!msg) return null;
  return (
    <div className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-lg shadow-lg text-sm text-white ${type === 'error' ? 'bg-rose-600' : 'bg-emerald-600'}`}>
      {msg}
    </div>
  );
}

export default function Settings() {
  const [prompt, setPrompt]           = useState('');
  const [emailPrompt, setEmailPrompt] = useState('');
  const [loading, setLoading]         = useState(true);
  const [saving, setSaving]           = useState(false);
  const [savingEmail, setSavingEmail] = useState(false);
  const [toast, setToast]             = useState(null);

  function showToast(msg, type = 'ok') {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  }

  useEffect(() => {
    Promise.all([
      fetch('/api/settings/ai_prompt').then(r => r.json()),
      fetch('/api/settings/ai_prompt_email').then(r => r.json()),
    ])
      .then(([chat, email]) => {
        setPrompt(chat.value || '');
        setEmailPrompt(email.value || '');
        setLoading(false);
      })
      .catch(() => { setLoading(false); showToast('Erro ao carregar configurações', 'error'); });
  }, []);

  async function handleSave() {
    setSaving(true);
    try {
      const res = await fetch('/api/settings/ai_prompt', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ value: prompt }),
      });
      if (!res.ok) throw new Error();
      showToast('Prompt de chat salvo');
    } catch {
      showToast('Erro ao salvar', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveEmail() {
    setSavingEmail(true);
    try {
      const res = await fetch('/api/settings/ai_prompt_email', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ value: emailPrompt }),
      });
      if (!res.ok) throw new Error();
      showToast('Prompt de e-mail salvo');
    } catch {
      showToast('Erro ao salvar', 'error');
    } finally {
      setSavingEmail(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Configurações</h1>
        <p className="text-sm text-slate-500 mt-1">Ajuste o comportamento da IA de atendimento.</p>
      </div>

      <div className="bg-white border border-ink-100 rounded-xl p-6 space-y-4">
        <div>
          <h2 className="text-lg font-semibold flex items-center gap-2">🤖 Prompt da IA — Chat (WhatsApp / Instagram)</h2>
          <p className="text-sm text-slate-500 mt-1">
            Prompt usado para conversas em canais de chat (WhatsApp e Instagram).
            Use <code className="bg-ink-100 px-1 rounded text-xs">{'{{LEAD_CONTEXT}}'}</code> para
            inserir automaticamente os dados do lead.
          </p>
        </div>

        {loading ? (
          <div className="text-slate-400 text-sm">Carregando...</div>
        ) : (
          <>
            <textarea
              value={prompt}
              onChange={e => setPrompt(e.target.value)}
              rows={18}
              className="w-full rounded-lg border border-ink-200 px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-accent-400 resize-y"
              placeholder="Digite aqui o prompt da IA..."
            />
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-400">{prompt.length} caracteres</span>
              <button
                onClick={handleSave}
                disabled={saving}
                className="px-4 py-2 bg-accent-500 text-white rounded-lg text-sm font-medium hover:bg-accent-600 disabled:opacity-50 transition-colors"
              >
                {saving ? 'Salvando...' : 'Salvar prompt'}
              </button>
            </div>
          </>
        )}
      </div>

      <div className="bg-white border border-ink-100 rounded-xl p-6 space-y-4">
        <div>
          <h2 className="text-lg font-semibold flex items-center gap-2">📧 Prompt da IA — E-mail</h2>
          <p className="text-sm text-slate-500 mt-1">
            Prompt usado para respostas via e-mail. A IA responde imediatamente e de forma completa,
            sem espera de debounce. Use o mesmo placeholder{' '}
            <code className="bg-ink-100 px-1 rounded text-xs">{'{{LEAD_CONTEXT}}'}</code> para os dados do lead.
          </p>
        </div>

        {loading ? (
          <div className="text-slate-400 text-sm">Carregando...</div>
        ) : (
          <>
            <textarea
              value={emailPrompt}
              onChange={e => setEmailPrompt(e.target.value)}
              rows={18}
              className="w-full rounded-lg border border-ink-200 px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-accent-400 resize-y"
              placeholder="Digite aqui o prompt de e-mail da IA..."
            />
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-400">{emailPrompt.length} caracteres</span>
              <button
                onClick={handleSaveEmail}
                disabled={savingEmail}
                className="px-4 py-2 bg-accent-500 text-white rounded-lg text-sm font-medium hover:bg-accent-600 disabled:opacity-50 transition-colors"
              >
                {savingEmail ? 'Salvando...' : 'Salvar prompt'}
              </button>
            </div>
          </>
        )}
      </div>

      <Toast msg={toast?.msg} type={toast?.type} />
    </div>
  );
}
