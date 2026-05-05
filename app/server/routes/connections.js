import { Router } from 'express';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  listSourceKeys, createSourceKey, deleteSourceKey,
  listChannels, getChannel, upsertChannel,
  getOutbound, upsertOutbound,
} from '../repositories/connectionRepo.js';

const router = Router();

// Resolve the Evolution API global key (AUTHENTICATION_API_KEY) automatically.
// Looks at: explicit env var → sibling evolution-api/.env file.
function getEvolutionGlobalKey() {
  if (process.env.EVOLUTION_GLOBAL_API_KEY) return process.env.EVOLUTION_GLOBAL_API_KEY;
  try {
    const envPath = resolve(process.cwd(), '../evolution-api/.env');
    const content = readFileSync(envPath, 'utf8');
    const match = content.match(/^AUTHENTICATION_API_KEY\s*=\s*(.+)$/m);
    return match ? match[1].trim().replace(/^["']|["']$/g, '') : null;
  } catch {
    return null;
  }
}

// ─── Source Keys ──────────────────────────────────────────────────────────────

router.get('/keys', (_req, res) => {
  const keys = listSourceKeys().map(k => ({
    ...k,
    key_value: k.key_value.slice(0, 6) + '••••••••••••••••••••••••••',
  }));
  res.json(keys);
});

router.post('/keys', (req, res) => {
  const { name, sourceTag } = req.body;
  if (!name || !sourceTag) {
    return res.status(400).json({ error: 'name and sourceTag are required' });
  }
  const key = createSourceKey(name.trim(), sourceTag.trim().toLowerCase().replace(/\s+/g, '-'));
  res.status(201).json(key);
});

router.delete('/keys/:id', (req, res) => {
  deleteSourceKey(parseInt(req.params.id, 10));
  res.json({ ok: true });
});

// ─── Channels config ──────────────────────────────────────────────────────────

router.get('/channels', (_req, res) => {
  const channels = listChannels().map(ch => maskChannelConfig(ch));
  res.json(channels);
});

router.put('/channels/:type', (req, res) => {
  const { type } = req.params;
  if (!['whatsapp', 'instagram', 'email'].includes(type)) {
    return res.status(400).json({ error: 'invalid channel type' });
  }
  const { config = {}, enabled = false } = req.body;

  // If a sensitive field was not changed in the UI it comes back as '••••••••'.
  // Merge with existing values so we don't overwrite with the mask placeholder.
  const MASK = '••••••••';
  const SENSITIVE = ['api_key', 'access_token', 'page_token', 'password', 'verify_token'];
  const existing = getChannel(type)?.config || {};
  const cleanConfig = { ...config };
  for (const field of SENSITIVE) {
    if (cleanConfig[field] === MASK) {
      cleanConfig[field] = existing[field] || '';
    }
    if (!cleanConfig[field]) delete cleanConfig[field];
  }

  const updated = upsertChannel(type, cleanConfig, enabled);
  res.json(maskChannelConfig(updated));
});

function maskChannelConfig(ch) {
  const masked = { ...ch.config };
  for (const key of ['api_key', 'access_token', 'page_token', 'password', 'verify_token']) {
    if (masked[key]) masked[key] = '••••••••';
  }
  return { ...ch, config: masked };
}

// ─── Instagram Page Subscription ─────────────────────────────────────────────

router.post('/instagram/subscribe', async (req, res) => {
  const stored = getChannel('instagram')?.config || {};
  const page_token = stored.page_token;

  if (!page_token) {
    return res.status(400).json({ error: 'page_token não configurado. Salve o canal primeiro.' });
  }

  try {
    // Identify the page/account linked to this token
    const meRes = await fetch(
      `https://graph.facebook.com/me?fields=id,name&access_token=${page_token}`,
      { signal: AbortSignal.timeout(8_000) }
    );
    const me = await meRes.json();
    if (me.error) return res.status(400).json({ error: `Token inválido: ${me.error.message}` });

    // Subscribe the page to receive message webhooks
    const subRes = await fetch(
      `https://graph.facebook.com/${me.id}/subscribed_apps`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ access_token: page_token, subscribed_fields: 'messages' }),
        signal: AbortSignal.timeout(8_000),
      }
    );
    const sub = await subRes.json();
    if (sub.error) return res.status(400).json({ error: `Erro ao assinar: ${sub.error.message}` });

    res.json({ ok: true, page: me.name, pageId: me.id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Outbound Connection ──────────────────────────────────────────────────────

router.get('/outbound', (_req, res) => {
  const outbound = getOutbound();
  if (outbound?.access_token) outbound.access_token = '••••••••';
  res.json(outbound || { type: 'webhook', enabled: 0 });
});

router.put('/outbound', (req, res) => {
  const { type, name, url, access_token, enabled } = req.body;
  const updated = upsertOutbound({ type, name, url, access_token, enabled });
  if (updated?.access_token) updated.access_token = '••••••••';
  res.json(updated);
});

// ─── WhatsApp QR Linking ──────────────────────────────────────────────────────

const MASK = '••••••••';

router.post('/whatsapp/link/start', async (req, res) => {
  let { webhook_url, instance, our_webhook } = req.body;

  const stored = getChannel('whatsapp')?.config || {};
  if (!webhook_url) webhook_url = stored.webhook_url;
  if (!instance) instance = stored.instance;

  if (!webhook_url || !instance) {
    return res.status(400).json({ error: 'Preencha a URL do Evolution e o nome da instância.' });
  }

  // Auto-detect the global admin key from Evolution's .env (or env var)
  const globalKey = getEvolutionGlobalKey();
  if (!globalKey) {
    return res.status(500).json({
      error: 'Não foi possível ler a AUTHENTICATION_API_KEY do evolution-api/.env. Defina EVOLUTION_GLOBAL_API_KEY no .env do app.',
    });
  }

  const baseHeaders = { 'Content-Type': 'application/json', apikey: globalKey };

  try {
    // Create instance — response includes the generated instance apikey in `hash` (plain string)
    const createRes = await fetch(`${webhook_url}/instance/create`, {
      method: 'POST',
      headers: baseHeaders,
      body: JSON.stringify({ instanceName: instance, integration: 'WHATSAPP-BAILEYS' }),
      signal: AbortSignal.timeout(10_000),
    });
    const createData = await createRes.json().catch(() => ({}));

    // In Evolution API v2, `hash` is a plain string (the instance API key)
    const capturedKey = (typeof createData.hash === 'string' ? createData.hash : null)
      || createData.instance?.apikey
      || stored.api_key
      || globalKey;

    const authHeaders = { 'Content-Type': 'application/json', ...(capturedKey ? { apikey: capturedKey } : {}) };

    // Pre-configure our webhook on the instance
    if (our_webhook) {
      await fetch(`${webhook_url}/webhook/set/${instance}`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ url: our_webhook, enabled: true, events: ['MESSAGES_UPSERT'] }),
        signal: AbortSignal.timeout(5_000),
      }).catch(() => {});
    }

    // Get QR code
    const connectRes = await fetch(`${webhook_url}/instance/connect/${instance}`, {
      headers: authHeaders,
      signal: AbortSignal.timeout(10_000),
    });
    const data = await connectRes.json();

    // Instance already connected — no QR needed
    if (data.instance?.state === 'open') {
      return res.json({ already_connected: true, api_key: capturedKey });
    }

    // QR code is returned directly (connecting/close state) or nested (unknown state)
    const qrcode = data.base64 || data.qrcode?.base64;
    if (!qrcode) {
      return res.status(502).json({
        error: `Evolution API não retornou QR code. Resposta: ${JSON.stringify(data).slice(0, 300)}`,
      });
    }

    res.json({ qrcode, api_key: capturedKey });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/whatsapp/link/status', async (req, res) => {
  let { webhook_url, api_key, instance } = req.body;

  const stored = getChannel('whatsapp')?.config || {};
  if (!webhook_url) webhook_url = stored.webhook_url;
  if (!instance) instance = stored.instance;
  if (!api_key || api_key === MASK) api_key = stored.api_key || getEvolutionGlobalKey();

  if (!webhook_url || !api_key || !instance) {
    return res.status(400).json({ error: 'missing params', state: 'error' });
  }

  try {
    const r = await fetch(`${webhook_url}/instance/connectionState/${instance}`, {
      headers: { apikey: api_key },
      signal: AbortSignal.timeout(5_000),
    });
    const data = await r.json();
    const state = data.instance?.state || data.state || 'unknown';
    res.json({ state });
  } catch (err) {
    res.status(500).json({ error: err.message, state: 'error' });
  }
});

// ─── Outbound Connection ──────────────────────────────────────────────────────

router.post('/outbound/test', async (req, res) => {
  const outbound = getOutbound();
  const testUrl = outbound?.url;
  if (!testUrl) {
    return res.status(400).json({ ok: false, error: 'no url configured' });
  }
  const start = Date.now();
  try {
    const headers = { 'Content-Type': 'application/json' };
    if (outbound.access_token) headers['Authorization'] = `Bearer ${outbound.access_token}`;
    const r = await fetch(testUrl, { method: 'HEAD', headers, signal: AbortSignal.timeout(5000) });
    res.json({ ok: r.ok || r.status < 500, statusCode: r.status, latencyMs: Date.now() - start });
  } catch (err) {
    res.json({ ok: false, error: err.message, latencyMs: Date.now() - start });
  }
});

export default router;
