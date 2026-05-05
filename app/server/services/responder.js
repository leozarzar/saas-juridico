import { createMessage } from '../repositories/messageRepo.js';
import { broadcast } from '../ws/broadcaster.js';
import { firstReply, qualifyingQuestion } from './templates.js';

function isoOffset(seconds) {
  return new Date(Date.now() + seconds * 1000).toISOString().replace('T', ' ').slice(0, 19);
}

export function generateConversation({ lead }) {
  const messages = [];

  const reply = createMessage({
    leadId: lead.id,
    direction: 'outbound',
    author: 'bot',
    content: firstReply({ name: lead.name, legalType: lead.legal_type }),
  });
  messages.push(reply);
  broadcast('message.created', { leadId: lead.id, message: reply });

  const followUpAt = isoOffset(45);
  const followUp = createMessage({
    leadId: lead.id,
    direction: 'outbound',
    author: 'bot',
    content: qualifyingQuestion(lead.legal_type),
    createdAt: followUpAt,
  });
  messages.push(followUp);
  broadcast('message.created', { leadId: lead.id, message: followUp });

  return messages;
}
