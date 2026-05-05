import { getChannel } from '../../repositories/connectionRepo.js';

export async function sendWhatsAppText(phone, text) {
  const channel = getChannel('whatsapp');
  if (!channel?.enabled) return;

  const { webhook_url, api_key, instance } = channel.config || {};
  if (!webhook_url || !api_key || !instance) return;

  await fetch(`${webhook_url}/message/sendText/${instance}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: api_key },
    body: JSON.stringify({ number: phone, text }),
    signal: AbortSignal.timeout(10_000),
  });
}
