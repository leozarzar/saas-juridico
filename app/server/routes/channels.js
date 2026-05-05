import { Router } from 'express';
import { getChannel } from '../repositories/connectionRepo.js';
import { ingestEvent } from '../services/ingestion.js';
import { addEmail, getAll } from '../services/channels/mockEmailInbox.js';

const router = Router();

// ─── WhatsApp (Evolution API) ─────────────────────────────────────────────────

function hasEvolutionWhatsAppConfig(channel) {
  const { webhook_url, api_key, instance } = channel?.config || {};
  return Boolean(
    channel?.enabled
    && String(webhook_url || '').trim()
    && String(api_key || '').trim()
    && String(instance || '').trim()
  );
}

function isMockWhatsAppPayload(req) {
  return req.body?.mock === true || req.body?.source === 'mock';
}

router.post('/whatsapp/webhook', async (req, res) => {
  const channel = getChannel('whatsapp');
  const isMock = isMockWhatsAppPayload(req);
  if (!isMock && !hasEvolutionWhatsAppConfig(channel)) return res.sendStatus(200);

  const { event, data } = req.body;
  const normalizedEvent = (event || '').replace(/[.\-]/g, '_').toUpperCase();
  if (normalizedEvent !== 'MESSAGES_UPSERT') return res.sendStatus(200);
  if (data?.key?.fromMe) return res.sendStatus(200);

  const remoteJid = data?.key?.remoteJid || '';
  if (remoteJid.endsWith('@g.us')) return res.sendStatus(200);

  const phone = remoteJid.replace('@s.whatsapp.net', '');
  const name = data?.pushName || phone;
  const message =
    data?.message?.conversation ||
    data?.message?.extendedTextMessage?.text ||
    data?.message?.imageMessage?.caption ||
    '';

  if (!message.trim()) return res.sendStatus(200);

  const result = await ingestEvent({
    source: 'whatsapp',
    identifiers: [{ kind: 'phone', value: phone }],
    name,
    content: message,
    raw: { ...req.body, mock: isMock },
  });

  if (result.isFiltered) return res.json({ ok: true, filtered: true, reason: result.reason });
  res.json({ ok: true, leadId: result.lead.id, eventId: result.event.id });
});

// ─── Instagram (Meta Business API) ───────────────────────────────────────────

router.get('/instagram/webhook', (req, res) => {
  const channel = getChannel('instagram');
  const verifyToken = channel?.config?.verify_token;

  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token === verifyToken) {
    return res.send(challenge);
  }
  res.sendStatus(403);
});

router.post('/instagram/webhook', async (req, res) => {
  const channel = getChannel('instagram');
  const isMock = req.body?.mock === true;
  if (!isMock && !channel?.enabled) return res.sendStatus(200);

  const pageToken = channel?.config?.page_token;
  const entries = req.body?.entry || [];
  let lastResult = null;

  for (const entry of entries) {
    const messagingEvents = entry.messaging || [];
    const changesEvents = (entry.changes || [])
      .filter(c => c.field === 'messages' && c.value?.message)
      .map(c => c.value);

    for (const event of [...messagingEvents, ...changesEvents]) {
      const psid = event?.sender?.id;
      const text = event?.message?.text;
      if (!psid || !text) continue;

      let name = event?.senderName || null;
      if (!name && pageToken) {
        try {
          const r = await fetch(
            `https://graph.facebook.com/${psid}?fields=name&access_token=${pageToken}`,
            { signal: AbortSignal.timeout(3000) }
          );
          const data = await r.json();
          if (data.name) name = data.name;
        } catch { /* ignore */ }
      }

      const result = await ingestEvent({
        source: 'instagram',
        identifiers: [{ kind: 'instagram_psid', value: psid }],
        name,
        content: text,
        raw: event,
      });
      if (result && !result.isFiltered) lastResult = result;
    }
  }

  if (isMock && lastResult) return res.json({ ok: true, leadId: lastResult.lead.id, eventId: lastResult.event.id });
  res.sendStatus(200);
});

// ─── Email (mock inbox + manual poll trigger) ─────────────────────────────────

router.post('/email/mock', (req, res) => {
  const { fromName, from, subject, body } = req.body;
  if (!from || !body) return res.status(400).json({ ok: false, error: 'from and body are required' });
  const email = addEmail({ fromName, from, subject, body });
  res.json({ ok: true, email });
});

router.get('/email/mock', (_req, res) => {
  res.json({ ok: true, emails: getAll() });
});

router.post('/email/poll', async (req, res) => {
  try {
    const { pollOnce } = await import('../services/channels/emailPoller.js');
    const count = await pollOnce();
    res.json({ ok: true, processed: count });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message, detail: err.cause?.message || err.responseText || undefined });
  }
});

export default router;
