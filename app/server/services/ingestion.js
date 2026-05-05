import { createLead, getLeadById, updateLead } from '../repositories/leadRepo.js';
import {
  findIdentifier,
  tryInsertIdentifier,
  listByLead as listIdentifiers,
} from '../repositories/identifierRepo.js';
import { createEvent, countByLead } from '../repositories/eventRepo.js';
import { createSuggestion } from '../repositories/mergeSuggestionRepo.js';
import { logEvent } from '../repositories/eventLogRepo.js';
import { createMessage } from '../repositories/messageRepo.js';
import { broadcast } from '../ws/broadcaster.js';
import { processLead } from './pipeline.js';
import { enqueueAICheck, enqueueEmailAIResponse } from './aiConversation.js';
import { dispatch } from './crmDispatcher.js';
import { canonicalizeName } from '../utils/nameCanonicalizer.js';
import { extractAndCheckSpam } from './classifier.js';
import { checkRepetition } from './noiseFilter.js';

const KIND = {
  PHONE: 'phone',
  EMAIL: 'email',
  IG_PSID: 'instagram_psid',
  IG_HANDLE: 'instagram_handle',
};

export function normalizeIdentifier(kind, value) {
  if (!value) return null;
  const v = String(value).trim();
  if (!v) return null;
  switch (kind) {
    case KIND.PHONE: {
      const digits = v.replace(/\D/g, '');
      return digits || null;
    }
    case KIND.EMAIL:
      return v.toLowerCase();
    case KIND.IG_HANDLE:
      return v.replace(/^@/, '').toLowerCase();
    case KIND.IG_PSID:
      return v;
    default:
      return v;
  }
}

export const normalizeName = canonicalizeName;

/**
 * Localiza o lead correspondente ao conjunto de identificadores,
 * respeitando a regra do fluxograma:
 *
 *   - Nenhum match            → cria lead novo
 *   - Match encontrado        → compara nome:
 *       • mesmo nome (ou sem nome para comparar) → usa lead existente
 *       • nomes diferentes    → cria lead novo
 *         (a colisão de identificador ao inserir irá gerar merge_suggestion)
 *   - Múltiplos leads conflitantes → usa o mais antigo, sugere merge dos outros
 */
function resolveLeadWithNameCheck({ identifiers, name }) {
  const matches = new Map();
  for (const ident of identifiers) {
    const existing = findIdentifier(ident.kind, ident.value);
    if (!existing) continue;
    if (!matches.has(existing.lead_id)) {
      matches.set(existing.lead_id, { leadId: existing.lead_id, viaIdentifiers: [] });
    }
    matches.get(existing.lead_id).viaIdentifiers.push(ident);
  }

  // Sem match → lead novo
  if (matches.size === 0) {
    const lead = createLead({ name });
    return { lead, isNew: true, conflictingMatches: [] };
  }

  const sortedIds = [...matches.keys()].sort((a, b) => a - b);
  const winnerId  = sortedIds[0];
  const winnerLead = getLeadById(winnerId);
  const conflictingMatches = sortedIds.slice(1).map(id => matches.get(id));

  // Comparação de nome (só quando há exatamente 1 match e ambos têm nome)
  if (matches.size === 1 && name && winnerLead.name) {
    const incomingNorm = canonicalizeName(name);
    const existingNorm = canonicalizeName(winnerLead.name);
    if (incomingNorm && existingNorm && incomingNorm !== existingNorm) {
      // Nomes diferentes → lead novo; colisão de identificador vai gerar merge_suggestion
      const newLead = createLead({ name });
      return { lead: newLead, isNew: true, conflictingMatches: [] };
    }
  }

  return { lead: winnerLead, isNew: false, conflictingMatches };
}

/**
 * Ponto de entrada para todos os eventos de entrada.
 * Segue exatamente o fluxograma da Fase 1:
 *   1. Filtro de ruído
 *   2. Filtro de repetição
 *   3. Análise via IA (extração de dados + spam)
 *   4. Checagem de duplicação com comparação de nome
 *   5. Registrar evento
 *
 * @param {object} params
 * @param {string} params.source        whatsapp|instagram|email|form|api
 * @param {Array<{kind: string, value: string}>} params.identifiers
 * @param {string} [params.name]
 * @param {string} params.content
 * @param {object} [params.raw]
 * @param {string} [params.occurredAt]
 */
export async function ingestEvent({
  source,
  identifiers = [],
  name = null,
  content = '',
  raw = null,
  occurredAt = null,
}) {
  const msg = (content || '').trim();

  // ── 1. Filtro de ruído: mensagem vazia ou muito curta ────────────────
  if (!msg || msg.length < 3) {
    broadcast('lead.noise_filtered', { reason: 'empty', source });
    return { isFiltered: true, reason: 'empty' };
  }

  // ── 2. Normaliza identificadores do payload ──────────────────────────
  const normalizedIds = identifiers
    .map(i => ({ kind: i.kind, value: normalizeIdentifier(i.kind, i.value) }))
    .filter(i => i.value);

  // ── 3. Filtro de repetição ───────────────────────────────────────────
  const repetition = checkRepetition(normalizedIds, msg);
  if (repetition.isRepeat) {
    broadcast('lead.event_repeated', { reason: 'duplicate_message', source });
    return { isFiltered: true, reason: 'repeated' };
  }

  // ── 4. Análise via IA: extração de dados de contato + spam ───────────
  //    Identifica no corpo da mensagem: nome, email, telefone, Instagram.
  //    Também detecta spam de forma sofisticada.
  const aiResult = await extractAndCheckSpam(msg);

  if (aiResult.isSpam) {
    broadcast('lead.noise_filtered', { reason: 'spam', source });
    return { isFiltered: true, reason: 'spam' };
  }

  // Combina IDs do payload com IDs extraídos pela IA
  const extracted = aiResult.extracted;
  const extractedIds = [
    ...(extracted.phones || []).map(v => ({ kind: KIND.PHONE,     value: normalizeIdentifier(KIND.PHONE, v) })),
    ...(extracted.emails || []).map(v => ({ kind: KIND.EMAIL,     value: normalizeIdentifier(KIND.EMAIL, v) })),
    ...(extracted.instagram_handles || []).map(v => ({ kind: KIND.IG_HANDLE, value: normalizeIdentifier(KIND.IG_HANDLE, v) })),
  ].filter(i => i.value);

  const allIds = [...normalizedIds];
  for (const eid of extractedIds) {
    if (!allIds.some(e => e.kind === eid.kind && e.value === eid.value)) {
      allIds.push(eid);
    }
  }

  // Usa o nome extraído pela IA se o payload não forneceu um
  const effectiveName = name || (extracted.names?.[0] || null);

  // ── 5. Checagem de duplicação com comparação de nome ─────────────────
  const { lead, isNew, conflictingMatches } = resolveLeadWithNameCheck({
    identifiers: allIds,
    name: effectiveName,
  });

  const mergeSuggestions = [];

  // Conflitos de leads (múltiplos leads apontados por identificadores distintos)
  for (const match of conflictingMatches) {
    const sugg = createSuggestion({
      leadAId: lead.id,
      leadBId: match.leadId,
      reason: 'identifier_collision',
      reasonDetail: { identifiers: match.viaIdentifiers },
    });
    if (sugg) mergeSuggestions.push(sugg);
  }

  // ── 6. Registra o evento ─────────────────────────────────────────────
  const event = createEvent({
    leadId: lead.id,
    source,
    kind: 'message',
    data: {
      content,
      identifiers_in_payload: normalizedIds,
      name_in_payload: name || null,
      ai_extracted: extracted,
      raw,
    },
    occurredAt,
  });

  // ── 6b. Salva mensagem inbound na tabela messages (usada pelo histórico da IA) ──
  createMessage({
    leadId: lead.id,
    direction: 'inbound',
    author: source,
    content: msg,
    createdAt: occurredAt || null,
  });

  // ── 7. Insere identificadores; colisão → sugestão de merge ───────────
  for (const ident of allIds) {
    const result = tryInsertIdentifier({
      leadId: lead.id,
      kind: ident.kind,
      value: ident.value,
      sourceEventId: event.id,
    });
    if (!result.ok) {
      const sugg = createSuggestion({
        leadAId: lead.id,
        leadBId: result.conflict.lead_id,
        reason: 'identifier_collision',
        reasonDetail: { identifiers: [ident] },
      });
      if (sugg) mergeSuggestions.push(sugg);
    }
  }

  // ── 8. Atualiza nome do lead se necessário ───────────────────────────
  if (effectiveName) {
    const cur = (lead.name || '').trim();
    if (!cur || cur.length < effectiveName.trim().length) {
      updateLead(lead.id, { name: effectiveName.trim() });
    }
  } else {
    updateLead(lead.id, {});
  }

  const refreshedLead = getLeadById(lead.id);
  const allIdentifiers = listIdentifiers(lead.id);

  // ── 9. Logs e broadcast ──────────────────────────────────────────────
  logEvent({ leadId: lead.id, eventId: event.id, step: 'received', status: 'success' });

  if (isNew) {
    broadcast('lead.received', { lead: refreshedLead, event, identifiers: allIdentifiers });
    // Envia ao CRM imediatamente na criação, sem esperar pela IA
    setImmediate(async () => {
      try {
        const ids   = listIdentifiers(lead.id);
        const phone = ids.find(i => i.kind === 'phone')?.value || '';
        const fresh = getLeadById(lead.id);
        await dispatch({ lead: { ...fresh, phone, source }, activity: null });
      } catch (err) {
        console.warn('[ingestion] dispatch inicial ao CRM falhou:', err.message);
      }
    });
  } else {
    broadcast('lead.event_added', { leadId: lead.id, lead: refreshedLead, event, identifiers: allIdentifiers });
  }

  for (const sugg of mergeSuggestions) {
    broadcast('lead.merge_suggested', { suggestion: sugg });
  }

  // ── 10. Dispara pipeline assíncrono e IA de conversa ────────────────
  const eventCount = countByLead(lead.id);
  setImmediate(() => {
    processLead(lead.id, { triggeringEventId: event.id, isFirstEvent: eventCount === 1 })
      .catch(err => console.error('[pipeline] error', err));
  });

  // Agenda ciclo da IA de conversa (debounce de 8s, só roda se lead tiver tag 'IA')
  if (refreshedLead.tags?.includes('IA')) {
    if (source === 'email') {
      enqueueEmailAIResponse(lead.id, event.id);
    } else {
      enqueueAICheck(lead.id, event.id);
    }
  }

  return { lead: refreshedLead, event, isNew, mergeSuggestions };
}
