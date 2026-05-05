import { findByName, getLeadById, updateLead } from '../repositories/leadRepo.js';
import {
  listByLead as listEvents,
  countByLead as countEvents,
} from '../repositories/eventRepo.js';
import { logEvent } from '../repositories/eventLogRepo.js';
import { createSuggestion } from '../repositories/mergeSuggestionRepo.js';
import { broadcast } from '../ws/broadcaster.js';
import { classify } from './classifier.js';
import { canonicalizeName } from '../utils/nameCanonicalizer.js';

async function runStep(leadId, eventId, step, fn) {
  logEvent({ leadId, eventId, step, status: 'started' });
  try {
    const result = await fn();
    logEvent({ leadId, eventId, step, status: 'success', detail: result?.__log });
    return result;
  } catch (err) {
    logEvent({ leadId, eventId, step, status: 'failed', detail: { error: err.message } });
    broadcast('pipeline.failed', { leadId, eventId, step, error: err.message });
    throw err;
  }
}

/**
 * Fase 2 — Pipeline assíncrono (classificação).
 *
 * Responsabilidades:
 *   1. Classifica tipo jurídico e temperatura do lead via IA (histórico completo).
 *   2. Checa se o nome do lead já existe em outro lead → gera merge_suggestion.
 *
 * Nota: resposta ao lead, criação de atividade e envio ao CRM são responsabilidade
 * do serviço aiConversation.js (para leads com tag "IA").
 *
 * @param {number} leadId
 * @param {object} ctx
 * @param {number} ctx.triggeringEventId
 * @param {boolean} [ctx.isFirstEvent]
 */
export async function processLead(leadId, ctx = {}) {
  let lead = getLeadById(leadId);
  if (!lead) return;
  if (lead.merged_into) return;

  const triggeringEventId = ctx.triggeringEventId;
  const isFirstEvent      = ctx.isFirstEvent ?? (countEvents(leadId) === 1);

  // -- Step 1: Classificacao via IA (historico completo) --
  const allEvents = listEvents(leadId).filter(e => e.kind === 'message');
  const history   = allEvents.map(e => ({ direction: 'inbound', content: e.data?.content || '' }));

  const classification = await runStep(leadId, triggeringEventId, 'classify', async () => {
    const c = await classify({ name: lead.name, history });
    return { ...c, __log: c };
  });

  lead = updateLead(leadId, {
    legal_type:                  classification.legalType,
    temperature:                 classification.temperature,
    classification_confidence:   classification.confidence,
    classification_reasoning:    classification.reasoning,
  });

  broadcast('lead.classified', {
    leadId,
    legalType:   classification.legalType,
    temperature: classification.temperature,
    confidence:  classification.confidence,
    reasoning:   classification.reasoning,
    lead,
  });

  // -- Step 2: Checagem de nome -- so no primeiro evento --
  if (!isFirstEvent) return;

  if (lead.name) {
    const normName = canonicalizeName(lead.name);
    if (normName) {
      const sameNameLeads = findByName(normName).filter(l => l.id !== leadId);
      for (const otherLead of sameNameLeads) {
        const sugg = createSuggestion({
          leadAId: leadId,
          leadBId: otherLead.id,
          reason: 'same_name',
          reasonDetail: { name_normalized: normName },
        });
        if (sugg) broadcast('lead.merge_suggested', { suggestion: sugg });
      }
    }
  }
}
