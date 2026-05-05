import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import { getChannel } from '../../repositories/connectionRepo.js';
import { ingestEvent } from '../ingestion.js';
import { drainUnread } from './mockEmailInbox.js';

async function injectLead(name, email, subject, message) {
  return ingestEvent({
    source: 'email',
    identifiers: [{ kind: 'email', value: email }],
    name,
    content: message,
    raw: { fromName: name, from: email, subject: subject || null, body: message },
  });
}

async function pollMockInbox() {
  const unread = drainUnread();
  for (const email of unread) {
    const body = email.subject ? `${email.subject}\n\n${email.body}` : email.body;
    await injectLead(email.fromName, email.from, email.subject || null, body.trim());
  }
  return unread.length;
}

export async function pollOnce() {
  const mockCount = await pollMockInbox();

  const channel = getChannel('email');
  if (!channel?.enabled) return mockCount;

  const { host, port, user, password, secure } = channel.config;
  if (!host || !user || !password) return 0;

  const client = new ImapFlow({
    host,
    port: port ? parseInt(port, 10) : 993,
    secure: secure !== false,
    auth: { user, pass: password },
    logger: false,
    emitLogs: false,
  });

  // Prevent unhandled 'error' events from crashing the process
  client.on('error', () => {});

  let count = 0;
  try {
    await client.connect();
    const lock = await client.getMailboxLock('INBOX');
    try {
      for await (const msg of client.fetch({ unseen: true }, { source: true })) {
        try {
          const parsed = await simpleParser(msg.source);
          const fromAddress = parsed.from?.value?.[0]?.address || user;
          const fromName = parsed.from?.value?.[0]?.name || fromAddress;
          const subject = parsed.subject || '';
          const text = (parsed.text || '').slice(0, 2000);
          const body = subject ? `${subject}\n\n${text}` : text;

          injectLead(fromName, fromAddress, body.trim());
          await client.messageFlagsAdd(msg.seq, ['\\Seen'], { useLabels: false });
          count++;
        } catch {
          // skip malformed messages
        }
      }
    } finally {
      lock.release();
    }
  } finally {
    await client.logout().catch(() => {});
  }
  return mockCount + count;
}

let _timer = null;

export function startEmailPoller() {
  if (_timer) return;

  async function tick() {
    try {
      const channel = getChannel('email');
      await pollOnce();
      _timer = setTimeout(tick, 10_000);
    } catch {
      _timer = setTimeout(tick, 10_000);
    }
  }

  _timer = setTimeout(tick, 10_000);
}

export function stopEmailPoller() {
  if (_timer) { clearTimeout(_timer); _timer = null; }
}
