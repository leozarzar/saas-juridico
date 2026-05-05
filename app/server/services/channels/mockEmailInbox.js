const inbox = [];
let nextId = 1;

export function addEmail({ fromName, from, subject = '', body }) {
  const email = {
    id: nextId++,
    from,
    fromName: fromName || from,
    subject,
    body,
    receivedAt: new Date().toISOString(),
    seen: false,
  };
  inbox.push(email);
  return email;
}

export function drainUnread() {
  const unread = inbox.filter(e => !e.seen);
  unread.forEach(e => { e.seen = true; });
  return unread;
}

export function getAll() {
  return [...inbox].reverse();
}
