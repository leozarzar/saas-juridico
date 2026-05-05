import { db } from '../config/db.js';
import { getLeadById, softMerge } from '../repositories/leadRepo.js';
import { transferToLead as transferIdentifiers } from '../repositories/identifierRepo.js';
import { transferToLead as transferEvents } from '../repositories/eventRepo.js';
import { transferToLead as transferMessages } from '../repositories/messageRepo.js';
import { transferToLead as transferNotes } from '../repositories/noteRepo.js';
import { transferToLead as transferActivities } from '../repositories/activityRepo.js';
import { getById, markResolved } from '../repositories/mergeSuggestionRepo.js';
import { broadcast } from '../ws/broadcaster.js';
import { processLead } from './pipeline.js';

/**
 * Executa um merge: lead_b vira lead_a (vencedor é o de menor id).
 * Move identificadores, eventos, messages e activities. Marca lead_b como merged_into=lead_a.
 */
export function executeMerge(suggestionId) {
  const sugg = getById(suggestionId);
  if (!sugg) throw new Error('suggestion_not_found');
  if (sugg.status !== 'pending') throw new Error(`already_resolved: ${sugg.status}`);

  const leadA = getLeadById(sugg.lead_a_id);
  const leadB = getLeadById(sugg.lead_b_id);
  if (!leadA || !leadB) throw new Error('lead_not_found');

  const winner = leadA.id < leadB.id ? leadA : leadB;
  const absorbed = leadA.id < leadB.id ? leadB : leadA;

  const tx = db.transaction(() => {
    transferIdentifiers(absorbed.id, winner.id);
    transferEvents(absorbed.id, winner.id);
    transferMessages(absorbed.id, winner.id);
    transferNotes(absorbed.id, winner.id);
    transferActivities(absorbed.id, winner.id);
    softMerge(absorbed.id, winner.id);
  });
  tx();

  const resolved = markResolved(suggestionId, 'accepted');
  broadcast('lead.merged', { winnerId: winner.id, absorbedId: absorbed.id, suggestion: resolved });

  // Reavalia o lead vencedor com todos os eventos consolidados
  setImmediate(() => {
    processLead(winner.id, { isFirstEvent: false })
      .catch(err => console.error('[pipeline] post-merge reeval error', err));
  });

  return { winnerId: winner.id, absorbedId: absorbed.id, suggestion: resolved };
}

export function rejectMerge(suggestionId) {
  const sugg = getById(suggestionId);
  if (!sugg) throw new Error('suggestion_not_found');
  if (sugg.status !== 'pending') throw new Error(`already_resolved: ${sugg.status}`);
  return markResolved(suggestionId, 'rejected');
}
