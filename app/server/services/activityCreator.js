import { createActivity } from '../repositories/activityRepo.js';
import { broadcast } from '../ws/broadcaster.js';
import { activityFor } from './templates.js';

export function createForLead({ lead, conversationSummary }) {
  const tpl = activityFor({ name: lead.name, temperature: lead.temperature, legalType: lead.legal_type });
  const dueAt = new Date(Date.now() + tpl.dueInMinutes * 60 * 1000).toISOString();

  const activity = createActivity({
    leadId: lead.id,
    title: tpl.title,
    description: `${tpl.description}\n\nResumo da conversa: ${conversationSummary}`,
    dueAt,
    priority: tpl.priority,
  });

  broadcast('activity.created', { activity });
  return activity;
}
