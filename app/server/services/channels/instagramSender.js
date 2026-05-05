import { getChannel } from '../../repositories/connectionRepo.js';

export async function sendInstagramText(psid, text) {
  const channel = getChannel('instagram');
  if (!channel?.enabled) return;

  const { page_token } = channel.config || {};
  if (!page_token) return;

  await fetch(`https://graph.facebook.com/v19.0/me/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      recipient: { id: psid },
      message: { text },
      access_token: page_token,
    }),
    signal: AbortSignal.timeout(10_000),
  });
}
