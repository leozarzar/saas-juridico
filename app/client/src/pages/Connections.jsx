import { useState, useEffect, useRef } from 'react';

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function api(method, path, body) {
  const res = await fetch(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  return res.json();
}

function Badge({ ok, label }) {
  return (
    <span className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full ${ok ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
      <span className={`size-1.5 rounded-full ${ok ? 'bg-emerald-500' : 'bg-slate-400'}`} />
      {label}
    </span>
  );
}

function Toast({ msg, type }) {
  if (!msg) return null;
  return (
    <div className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-lg shadow-lg text-sm text-white ${type === 'error' ? 'bg-rose-600' : 'bg-emerald-600'}`}>
      {msg}
    </div>
  );
}

function SectionCard({ title, icon, children }) {
  return (
    <div className="bg-white border border-ink-100 rounded-xl p-6 space-y-4">
      <h2 className="text-lg font-semibold flex items-center gap-2">{icon} {title}</h2>
      {children}
    </div>
  );
}

// ─── Section: API Keys ────────────────────────────────────────────────────────

function SourceKeysSection({ onToast }) {
  const [keys, setKeys] = useState([]);
  const [name, setName] = useState('');
  const [tag, setTag] = useState('');
  const [newKey, setNewKey] = useState(null);

  useEffect(() => {
    api('GET', '/api/connections/keys').then(data => Array.isArray(data) && setKeys(data));
  }, []);

  async function handleCreate(e) {
    e.preventDefault();
    const result = await api('POST', '/api/connections/keys', { name, sourceTag: tag });
    if (result.error) return onToast(result.error, 'error');
    setNewKey(result);
    setKeys(prev => [{ ...result, key_value: result.key_value.slice(0, 6) + '••••••••••••••••••••••••••' }, ...prev]);
    setName('');
    setTag('');
  }

  async function handleDelete(id) {
    await api('DELETE', `/api/connections/keys/${id}`);
    setKeys(prev => prev.filter(k => k.id !== id));
    onToast('Chave removida', 'success');
  }

  function copyKey(val) {
    navigator.clipboard.writeText(val);
    onToast('Chave copiada!', 'success');
  }

  return (
    <SectionCard title="Fontes de Entrada — API Keys" icon="🔑">
      <p className="text-sm text-slate-500">
        Inclua o header <code className="bg-slate-100 px-1 rounded text-xs">X-Source-Key: &lt;chave&gt;</code> nas suas requisições para identificar a origem automaticamente.
      </p>

      <form onSubmit={handleCreate} className="flex gap-2 flex-wrap">
        <input
          value={name}
          onChange={e => setName(e.target.value)}
          placeholder="Nome (ex: Landing Trabalhista)"
          className="border border-ink-200 rounded px-3 py-1.5 text-sm flex-1 min-w-40"
          required
        />
        <input
          value={tag}
          onChange={e => setTag(e.target.value)}
          placeholder="Tag de origem (ex: landing-trabalhista)"
          className="border border-ink-200 rounded px-3 py-1.5 text-sm flex-1 min-w-40"
          required
        />
        <button type="submit" className="bg-accent-500 text-white text-sm px-4 py-1.5 rounded hover:bg-accent-600">
          + Nova chave
        </button>
      </form>

      {newKey && (
        <div className="bg-amber-50 border border-amber-200 rounded p-3 text-sm">
          <p className="font-medium text-amber-800 mb-1">Copie a chave agora — ela não será exibida novamente:</p>
          <div className="flex items-center gap-2">
            <code className="bg-white border border-amber-200 rounded px-2 py-1 text-xs font-mono flex-1 break-all">{newKey.key_value}</code>
            <button onClick={() => copyKey(newKey.key_value)} className="text-xs text-amber-700 border border-amber-300 rounded px-2 py-1 hover:bg-amber-100 shrink-0">
              Copiar
            </button>
          </div>
        </div>
      )}

      {keys.length > 0 && (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-ink-100 text-left text-slate-500 text-xs">
              <th className="py-2 pr-4">Nome</th>
              <th className="py-2 pr-4">Chave</th>
              <th className="py-2 pr-4">Tag de origem</th>
              <th className="py-2 pr-4">Status</th>
              <th className="py-2" />
            </tr>
          </thead>
          <tbody>
            {keys.map(k => (
              <tr key={k.id} className="border-b border-ink-50">
                <td className="py-2 pr-4 font-medium">{k.name}</td>
                <td className="py-2 pr-4">
                  <code className="text-xs bg-slate-100 rounded px-1">{k.key_value}</code>
                </td>
                <td className="py-2 pr-4 text-slate-600">{k.source_tag}</td>
                <td className="py-2 pr-4"><Badge ok={k.enabled} label={k.enabled ? 'Ativo' : 'Inativo'} /></td>
                <td className="py-2 text-right">
                  <button onClick={() => handleDelete(k.id)} className="text-xs text-rose-500 hover:text-rose-700">
                    Remover
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </SectionCard>
  );
}

// ─── Section: Channels ────────────────────────────────────────────────────────

const BACKEND_ORIGIN = `${window.location.protocol}//${window.location.hostname}:7001`;

const CHANNEL_META = {
  whatsapp: {
    icon: '💬',
    label: 'WhatsApp (Evolution API)',
    fields: [
      { key: 'webhook_url', label: 'URL base do Evolution API', placeholder: 'http://localhost:7005', type: 'url' },
      { key: 'api_key', label: 'API Key (preenchida após escanear o QR)', placeholder: 'capturada automaticamente', type: 'password' },
      { key: 'instance', label: 'Nome da instância', placeholder: 'minha-instancia', type: 'text' },
    ],
    webhookInfo: () => `${BACKEND_ORIGIN}/api/channels/whatsapp/webhook`,
  },
  instagram: {
    icon: '📸',
    label: 'Instagram DM (Meta)',
    fields: [
      { key: 'page_token', label: 'Page Access Token', placeholder: '••••••••', type: 'password' },
      { key: 'verify_token', label: 'Verify Token', placeholder: 'token-secreto', type: 'text' },
    ],
    webhookInfo: () => `${BACKEND_ORIGIN}/api/channels/instagram/webhook`,
  },
  email: {
    icon: '📧',
    label: 'Email (IMAP)',
    fields: [
      { key: 'host', label: 'Servidor IMAP', placeholder: 'imap.gmail.com', type: 'text' },
      { key: 'port', label: 'Porta', placeholder: '993', type: 'number' },
      { key: 'user', label: 'Email', placeholder: 'captacao@firma.com.br', type: 'email' },
      { key: 'password', label: 'Senha / App Password', placeholder: '••••••••', type: 'password' },
      { key: 'interval_minutes', label: 'Verificar a cada (min)', placeholder: '5', type: 'number' },
    ],
  },
};

// ─── WhatsApp QR Linking ──────────────────────────────────────────────────────

function WhatsAppQRModal({ config, onSuccess, onClose }) {
  const [qrcode, setQrcode] = useState(null);
  const [status, setStatus] = useState('loading'); // loading | qr | connected | error
  const [errorMsg, setErrorMsg] = useState('');
  const capturedKeyRef = useRef(null);
  const pollRef = useRef(null);

  const ourWebhook = `${BACKEND_ORIGIN}/api/channels/whatsapp/webhook`;

  async function startLink() {
    setStatus('loading');
    setQrcode(null);
    clearInterval(pollRef.current);

    const res = await api('POST', '/api/connections/whatsapp/link/start', {
      webhook_url: config.webhook_url,
      instance: config.instance,
      our_webhook: ourWebhook,
    });

    if (res.error) {
      setStatus('error');
      setErrorMsg(res.error);
      return;
    }

    // Store the instance api_key returned by Evolution API
    if (res.api_key) capturedKeyRef.current = res.api_key;

    // Instance is already connected — skip QR flow
    if (res.already_connected) {
      setStatus('connected');
      onSuccess(capturedKeyRef.current);
      return;
    }

    setQrcode(res.qrcode);
    setStatus('qr');

    pollRef.current = setInterval(async () => {
      const s = await api('POST', '/api/connections/whatsapp/link/status', {
        webhook_url: config.webhook_url,
        instance: config.instance,
        api_key: capturedKeyRef.current,
      });
      if (s.state === 'open') {
        clearInterval(pollRef.current);
        setStatus('connected');
        onSuccess(capturedKeyRef.current);
      }
    }, 3000);
  }

  useEffect(() => {
    startLink();
    return () => clearInterval(pollRef.current);
  }, []);

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="bg-white rounded-xl shadow-2xl p-6 max-w-sm w-full mx-4 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-lg">💬 Vincular WhatsApp</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 text-2xl leading-none">×</button>
        </div>

        {status === 'loading' && (
          <div className="flex flex-col items-center py-8 gap-3">
            <div className="size-8 border-2 border-accent-500 border-t-transparent rounded-full animate-spin" />
            <p className="text-sm text-slate-500">Gerando QR code…</p>
          </div>
        )}

        {status === 'qr' && qrcode && (
          <div className="space-y-3">
            <p className="text-sm text-slate-600 text-center">
              Abra o WhatsApp no celular → <strong>Aparelhos conectados</strong> → Conectar aparelho
            </p>
            <div className="flex justify-center">
              <img src={qrcode} alt="QR Code WhatsApp" className="size-56 rounded border border-ink-100" />
            </div>
            <p className="text-xs text-slate-400 text-center animate-pulse">Aguardando leitura…</p>
            <button
              onClick={startLink}
              className="w-full text-xs text-slate-500 border border-ink-200 rounded px-3 py-1.5 hover:bg-ink-50"
            >
              Renovar QR
            </button>
          </div>
        )}

        {status === 'connected' && (
          <div className="flex flex-col items-center py-6 gap-3">
            <span className="text-5xl">✅</span>
            <p className="font-medium text-emerald-700 text-center">WhatsApp conectado com sucesso!</p>
            <p className="text-xs text-slate-400 text-center">O webhook já foi configurado automaticamente.</p>
            <button
              onClick={onClose}
              className="bg-accent-500 text-white text-sm px-6 py-1.5 rounded hover:bg-accent-600"
            >
              Fechar
            </button>
          </div>
        )}

        {status === 'error' && (
          <div className="flex flex-col items-center py-4 gap-3">
            <span className="text-4xl">⚠️</span>
            <p className="text-sm text-rose-600 text-center">{errorMsg}</p>
            <button
              onClick={startLink}
              className="bg-accent-500 text-white text-sm px-4 py-1.5 rounded hover:bg-accent-600"
            >
              Tentar novamente
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function ChannelCard({ channel, onToast }) {
  const meta = CHANNEL_META[channel.type];
  const [config, setConfig] = useState(channel.config || {});
  const [enabled, setEnabled] = useState(!!channel.enabled);
  const [saving, setSaving] = useState(false);
  const [showQR, setShowQR] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);

  async function testEmail() {
    setTesting(true);
    setTestResult(null);
    const result = await api('POST', '/api/channels/email/poll');
    setTesting(false);
    setTestResult(result);
  }

  async function save() {
    setSaving(true);
    const result = await api('PUT', `/api/connections/channels/${channel.type}`, { config, enabled });
    setSaving(false);
    if (result.error) return onToast(result.error, 'error');
    onToast(`${meta.label} salvo!`, 'success');
  }

  const webhookUrl = meta.webhookInfo ? meta.webhookInfo() : null;
  const configured = Object.values(config).some(v => v && v !== '••••••••');

  return (
    <div className="border border-ink-100 rounded-lg p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 font-medium">
          <span>{meta.icon}</span> {meta.label}
        </div>
        <div className="flex items-center gap-3">
          <Badge ok={configured} label={configured ? 'Configurado' : 'Não configurado'} />
          <label className="flex items-center gap-1.5 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={enabled}
              onChange={e => setEnabled(e.target.checked)}
              className="accent-accent-500"
            />
            Ativo
          </label>
        </div>
      </div>

      {webhookUrl && (
        <div className="text-xs text-slate-500 bg-slate-50 rounded px-3 py-2 flex items-center justify-between gap-2">
          <span>Webhook: <code className="font-mono">{webhookUrl}</code></span>
          <button onClick={() => { navigator.clipboard.writeText(webhookUrl); onToast('URL copiada!', 'success'); }}
            className="text-accent-600 hover:underline shrink-0">
            Copiar
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        {meta.fields.map(f => (
          <div key={f.key} className={f.key === 'host' || f.key === 'webhook_url' ? 'col-span-2' : ''}>
            <label className="block text-xs text-slate-500 mb-1">{f.label}</label>
            <input
              type={f.type}
              placeholder={f.placeholder}
              value={config[f.key] || ''}
              onChange={e => setConfig(prev => ({ ...prev, [f.key]: e.target.value }))}
              className="w-full border border-ink-200 rounded px-3 py-1.5 text-sm"
            />
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between gap-3">
        {channel.type === 'whatsapp' && (
          <button
            onClick={() => setShowQR(true)}
            disabled={!config.webhook_url || !config.instance}
            title={!config.webhook_url || !config.instance ? 'Preencha a URL do Evolution e o nome da instância primeiro' : ''}
            className="text-sm border border-emerald-300 text-emerald-700 px-4 py-1.5 rounded hover:bg-emerald-50 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            📱 Vincular via QR
          </button>
        )}
        {channel.type === 'email' && (
          <div className="flex items-center gap-3">
            {testResult && (
              <span className={`text-xs ${testResult.ok ? 'text-emerald-600' : 'text-rose-600'}`}>
                {testResult.ok
                  ? `✓ Conectado — ${testResult.processed} email(s) processado(s)`
                  : `✗ ${testResult.detail || testResult.error}`}
              </span>
            )}
            <button
              onClick={testEmail}
              disabled={testing}
              className="text-sm border border-ink-200 px-3 py-1.5 rounded hover:bg-ink-50 disabled:opacity-40"
            >
              {testing ? 'Testando…' : 'Testar conexão'}
            </button>
          </div>
        )}
        <div className="flex-1" />
        <button
          onClick={save}
          disabled={saving}
          className="bg-accent-500 text-white text-sm px-4 py-1.5 rounded hover:bg-accent-600 disabled:opacity-50"
        >
          {saving ? 'Salvando…' : 'Salvar'}
        </button>
      </div>

      {showQR && channel.type === 'whatsapp' && (
        <WhatsAppQRModal
          config={{ webhook_url: config.webhook_url, api_key: config.api_key, instance: config.instance }}
          onSuccess={async (capturedKey) => {
            const updatedConfig = { ...config, ...(capturedKey ? { api_key: capturedKey } : {}) };
            setConfig(updatedConfig);
            await api('PUT', '/api/connections/channels/whatsapp', { config: updatedConfig, enabled: true });
            setEnabled(true);
            setShowQR(false);
            onToast('WhatsApp vinculado e configuração salva!', 'success');
          }}
          onClose={() => setShowQR(false)}
        />
      )}
    </div>
  );
}

function ChannelsSection({ onToast }) {
  const [channels, setChannels] = useState([]);

  useEffect(() => {
    api('GET', '/api/connections/channels').then(data => Array.isArray(data) && setChannels(data));
  }, []);

  if (!channels.length) return <SectionCard title="Canais" icon="📡"><p className="text-sm text-slate-400">Carregando…</p></SectionCard>;

  return (
    <SectionCard title="Canais" icon="📡">
      <p className="text-sm text-slate-500">Configure os canais que enviam leads para o pipeline.</p>
      <div className="space-y-4">
        {channels.map(ch => (
          <ChannelCard key={ch.type} channel={ch} onToast={onToast} />
        ))}
      </div>
    </SectionCard>
  );
}

// ─── Section: Outbound ────────────────────────────────────────────────────────

function OutboundSection({ onToast }) {
  const [form, setForm] = useState({ type: 'webhook', name: '', url: '', access_token: '', enabled: true });
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api('GET', '/api/connections/outbound').then(data => {
      if (data && !data.error) setForm({
        type: data.type || 'webhook',
        name: data.name || '',
        url: data.url || '',
        access_token: '',
        enabled: !!data.enabled,
      });
    });
  }, []);

  async function save() {
    setSaving(true);
    const result = await api('PUT', '/api/connections/outbound', form);
    setSaving(false);
    if (result.error) return onToast(result.error, 'error');
    onToast('Destino salvo!', 'success');
  }

  async function test() {
    setTesting(true);
    setTestResult(null);
    const result = await api('POST', '/api/connections/outbound/test');
    setTesting(false);
    setTestResult(result);
  }

  const set = (k, v) => setForm(prev => ({ ...prev, [k]: v }));

  return (
    <SectionCard title="Destino de Saída (CRM)" icon="📤">
      <p className="text-sm text-slate-500">Para onde os leads qualificados são enviados após o pipeline.</p>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-xs text-slate-500 mb-1">Tipo</label>
          <select
            value={form.type}
            onChange={e => set('type', e.target.value)}
            className="w-full border border-ink-200 rounded px-3 py-1.5 text-sm"
          >
            <option value="webhook">Webhook genérico</option>
            <option value="kommo">Kommo CRM</option>
          </select>
        </div>
        <div>
          <label className="block text-xs text-slate-500 mb-1">Nome (opcional)</label>
          <input
            value={form.name}
            onChange={e => set('name', e.target.value)}
            placeholder="Ex: Meetalo CRM"
            className="w-full border border-ink-200 rounded px-3 py-1.5 text-sm"
          />
        </div>
        <div className="col-span-2">
          <label className="block text-xs text-slate-500 mb-1">
            {form.type === 'kommo' ? 'Subdomínio Kommo (ex: minhaempresa.kommo.com)' : 'URL do Webhook'}
          </label>
          <input
            value={form.url}
            onChange={e => set('url', e.target.value)}
            placeholder={form.type === 'kommo' ? 'https://minhaempresa.kommo.com/api/v4/leads' : 'https://crm.exemplo.com/webhook/leads'}
            className="w-full border border-ink-200 rounded px-3 py-1.5 text-sm"
            type="url"
          />
        </div>
        <div className="col-span-2">
          <label className="block text-xs text-slate-500 mb-1">
            {form.type === 'kommo' ? 'Access Token (Long-lived)' : 'Bearer Token (opcional)'}
          </label>
          <input
            value={form.access_token}
            onChange={e => set('access_token', e.target.value)}
            placeholder="••••••••"
            type="password"
            className="w-full border border-ink-200 rounded px-3 py-1.5 text-sm"
          />
        </div>
      </div>

      <div className="flex items-center justify-between pt-2">
        <label className="flex items-center gap-2 text-sm cursor-pointer">
          <input
            type="checkbox"
            checked={form.enabled}
            onChange={e => set('enabled', e.target.checked)}
            className="accent-accent-500"
          />
          Ativo
        </label>

        <div className="flex items-center gap-3">
          {testResult && (
            <span className={`text-xs ${testResult.ok ? 'text-emerald-600' : 'text-rose-600'}`}>
              {testResult.ok ? `✓ ${testResult.statusCode} — ${testResult.latencyMs}ms` : `✗ ${testResult.error || testResult.statusCode}`}
            </span>
          )}
          <button
            onClick={test}
            disabled={testing || !form.url}
            className="text-sm border border-ink-200 px-3 py-1.5 rounded hover:bg-ink-50 disabled:opacity-40"
          >
            {testing ? 'Testando…' : 'Testar conexão'}
          </button>
          <button
            onClick={save}
            disabled={saving}
            className="bg-accent-500 text-white text-sm px-4 py-1.5 rounded hover:bg-accent-600 disabled:opacity-50"
          >
            {saving ? 'Salvando…' : 'Salvar'}
          </button>
        </div>
      </div>
    </SectionCard>
  );
}

// ─── Section: Inbound Info ────────────────────────────────────────────────────

function InboundSection({ onToast }) {
  const endpointUrl = `${BACKEND_ORIGIN}/api/leads`;

  return (
    <SectionCard title="Endpoint de Entrada (Webhook)" icon="📥">
      <p className="text-sm text-slate-500">Use esta URL para enviar leads de qualquer formulário ou sistema externo.</p>

      <div className="flex items-center gap-2 bg-slate-50 rounded px-3 py-2">
        <span className="text-xs font-medium text-slate-400 bg-slate-200 rounded px-1.5 py-0.5">POST</span>
        <code className="text-sm font-mono flex-1">{endpointUrl}</code>
        <button
          onClick={() => { navigator.clipboard.writeText(endpointUrl); onToast('URL copiada!', 'success'); }}
          className="text-xs text-accent-600 hover:underline shrink-0"
        >
          Copiar
        </button>
      </div>

      <div>
        <p className="text-xs font-medium text-slate-500 mb-2">Payload JSON:</p>
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-ink-100 text-left text-slate-400">
              <th className="py-1.5 pr-4">Campo</th>
              <th className="py-1.5 pr-4">Tipo</th>
              <th className="py-1.5 pr-4">Obrigatório</th>
              <th className="py-1.5">Descrição</th>
            </tr>
          </thead>
          <tbody className="text-slate-600">
            {[
              ['name', 'string', 'sim', 'Nome do lead'],
              ['phone', 'string', 'sim', 'Telefone (mín. 5 dígitos)'],
              ['message', 'string', 'não', 'Mensagem ou dúvida do lead'],
              ['source', 'string', 'não', 'Origem (ex: google-ads). Substituído pela API Key se usada'],
              ['submittedAt', 'ISO 8601', 'não', 'Data/hora do envio. Padrão: agora'],
            ].map(([field, type, req, desc]) => (
              <tr key={field} className="border-b border-ink-50">
                <td className="py-1.5 pr-4"><code className="bg-slate-100 rounded px-1">{field}</code></td>
                <td className="py-1.5 pr-4 text-slate-400">{type}</td>
                <td className="py-1.5 pr-4">{req === 'sim' ? <span className="text-rose-500">sim</span> : 'não'}</td>
                <td className="py-1.5">{desc}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="text-xs text-slate-400">
        Adicione <code className="bg-slate-100 rounded px-1">X-Source-Key: &lt;sua-chave&gt;</code> no header para identificar a origem automaticamente via API Key.
      </div>
    </SectionCard>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function Connections() {
  const [toast, setToast] = useState(null);

  function showToast(msg, type = 'success') {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Conexões</h1>

      <InboundSection onToast={showToast} />
      <SourceKeysSection onToast={showToast} />
      <ChannelsSection onToast={showToast} />
      <OutboundSection onToast={showToast} />

      <Toast msg={toast?.msg} type={toast?.type} />
    </div>
  );
}
