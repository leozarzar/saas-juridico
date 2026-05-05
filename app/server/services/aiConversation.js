/**
 * Serviço de conversa por IA (Fase 3 do fluxograma).
 *
 * Fluxo:
 *   1. Ingestion chama `enqueueAICheck(leadId, eventId)` após registrar o evento.
 *   2. Após 8 segundos, `checkAndRun` verifica se eventId ainda é o último evento do lead.
 *      - Se não for: outra mensagem chegou depois — esse ciclo é descartado.
 *      - Se for: a IA é executada.
 *   3. A IA recebe o histórico + contexto do lead e retorna um JSON estruturado com:
 *      - `resposta`: texto a ser enviado ao lead (ou null)
 *      - `operacoes`: lista de operações a executar (atualizar lead, criar atividade, etc.)
 *
 * Formato da resposta da IA:
 * {
 *   "resposta": "Olá! Em que posso ajudar?",
 *   "operacoes": [
 *     { "tipo": "AtualizarLead", "campos": { "nome": "...", "email": "..." } },
 *     { "tipo": "CriarAtividade", "titulo": "...", "descricao": "...", "prazo": "...", "prioridade": "normal" },
 *     { "tipo": "AtualizarAtividade", "id": 1, "campos": { "status": "done" } },
 *     { "tipo": "TransferirParaHumano", "motivo": "..." },
 *     { "tipo": "EnviarParaCRM" },
 *     { "tipo": "TomarNota", "conteudo": "..." },
 *     { "tipo": "ResolverMerge", "sugestao_id": 1, "acao": "aceitar" }
 *   ]
 * }
 */

import { GoogleGenerativeAI, SchemaType } from '@google/generative-ai';
import { env } from '../config/env.js';
import { getLeadById, updateLead } from '../repositories/leadRepo.js';
import { getLastMessageEvent, getEventById } from '../repositories/eventRepo.js';
import { listByLead as listMessages, createMessage } from '../repositories/messageRepo.js';
import { createNote, listByLead as listNotes } from '../repositories/noteRepo.js';
import { listByLead as listIdentifiers } from '../repositories/identifierRepo.js';
import { createActivity, listByLead as listActivities, updateActivity } from '../repositories/activityRepo.js';
import { listByLead as listMergeSuggestions } from '../repositories/mergeSuggestionRepo.js';
import { hasTag, removeTag } from '../repositories/tagRepo.js';
import { getSetting } from '../repositories/settingsRepo.js';
import { logEvent } from '../repositories/eventLogRepo.js';
import { broadcast } from '../ws/broadcaster.js';
import { sendWhatsAppText } from './channels/whatsappSender.js';
import { sendInstagramText } from './channels/instagramSender.js';
import { sendEmailReply } from './channels/emailSender.js';
import { dispatch, updateCrmStatus, dispatchCrmEvent, dispatchCrmActivity } from './crmDispatcher.js';
import { executeMerge, rejectMerge } from './mergeService.js';

const genai = env.GEMINI_API_KEY ? new GoogleGenerativeAI(env.GEMINI_API_KEY) : null;

// Data atual injetada em tempo de execução para o modelo usar datas corretas
function buildAIResponseSchema() {
  const today = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  return `Retorne um JSON com exatamente dois campos: "resposta" e "operacoes".

REGRAS:
1. "resposta" = texto enviado ao lead. NUNCA coloque notas internas aqui. Use TomarNota para anotações.
2. "operacoes" = array de ações a executar. Pode ser vazio [].
3. Ao confirmar OU remarcar qualquer reunião/consulta: inclua OBRIGATORIAMENTE CriarAtividade E CriarEvento na mesma resposta.
4. Em CriarEvento: os campos "data" (YYYY-MM-DD) e "hora" (HH:MM) são OBRIGATÓRIOS e devem conter a data/hora EXATA mencionada na conversa — nunca coloque no titulo, sempre nos campos separados.
5. Status CRM: em_contato | reuniao_marcada | em_analise | proposta_enviada | contratado | em_execucao | encerrado.

EXEMPLO — lead confirmou consulta para 07/05/2026 às 10h (hoje é ${today}):
{
  "resposta": "Perfeito! Consulta agendada para 07/05 às 10h. Até lá!",
  "operacoes": [
    { "tipo": "CriarAtividade", "titulo": "Consulta agendada", "descricao": "Consulta confirmada pelo WhatsApp", "prazo": "2026-05-07T10:00:00", "prioridade": "alta" },
    { "tipo": "CriarEvento", "titulo": "Consulta — Maria Silva", "data": "2026-05-07", "hora": "10:00", "notas": "Confirmado pelo WhatsApp" },
    { "tipo": "AtualizarStatusCRM", "status": "reuniao_marcada" },
    { "tipo": "TomarNota", "conteudo": "Consulta agendada para 07/05/2026 às 10h" }
  ]
}

ATENÇÃO: em CriarEvento, "data" deve ser "2026-05-07" (não null, não no titulo). "hora" deve ser "10:00" (não null). Use as datas e horas reais mencionadas na conversa.`;
}

const AI_RESPONSE_SCHEMA = buildAIResponseSchema;

/**
 * Schema para a chamada de decisão de merge por IA.
 * Recebe o contexto completo dos dois leads e decide se devem ser unificados.
 */
const AI_MERGE_DECISION_SCHEMA = `
Você é um sistema especializado em identificar se dois contatos são a mesma pessoa.

Analise os dados dos dois leads abaixo e decida se eles devem ser unificados (merge) ou mantidos separados.

Sinais de que SÃO a mesma pessoa:
- Mesmos identificadores (telefone, e-mail, CPF, CNPJ)
- Mesmo nome com pequenas variações (apelido, abreviação, nome social)
- Conversa com continuidade coerente ou assunto jurídico idêntico nos dois históricos
- Detalhes pessoais consistentes (cidade, situação familiar, tipo de caso)

Sinais de que NÃO são a mesma pessoa:
- Identificadores distintos sem sobreposição plausível
- Nomes sem nenhuma relação
- Assuntos jurídicos completamente diferentes
- Contextos pessoais incompatíveis

Retorne EXCLUSIVAMENTE um JSON válido (sem markdown, sem comentários):
{
  "decisao": "aceitar | rejeitar",
  "motivo": "explicação objetiva do raciocínio em 1-2 frases"
}
`;

// Mapa de timers ativos por lead — garante no máximo um timer por lead de cada vez.
const pendingTimers = new Map();

/**
 * Agenda a verificação de IA para um lead com debounce real de 8 segundos.
 * Cada nova mensagem do mesmo lead cancela o timer anterior antes de criar um novo,
 * garantindo que apenas UM disparo ocorra após o lead parar de escrever.
 */
export function enqueueAICheck(leadId, eventId) {
  const existing = pendingTimers.get(leadId);
  if (existing) {
    clearTimeout(existing);
    console.debug(`[ai-conv] lead ${leadId}: timer anterior cancelado (nova mensagem recebida)`);
  }

  const timer = setTimeout(() => {
    pendingTimers.delete(leadId);
    checkAndRun(leadId, eventId).catch(err => {
      console.error('[ai-conv] checkAndRun error:', err.message);
    });
  }, 8000);

  pendingTimers.set(leadId, timer);
}

/**
 * Dispara imediatamente a resposta da IA para um lead que chegou via e-mail.
 * Sem debounce — e-mails chegam completos de uma vez.
 */
export function enqueueEmailAIResponse(leadId, eventId) {
  setImmediate(() => runAIConversation(leadId, eventId, { channel: 'email' }).catch(err => {
    console.error('[ai-conv] email error:', err.message);
  }));
}

async function checkAndRun(leadId, eventId) {
  // Verifica se eventId ainda é o último evento do lead (debounce)
  const lastEvent = getLastMessageEvent(leadId);
  if (!lastEvent || lastEvent.id !== eventId) {
    console.debug(`[ai-conv] lead ${leadId}: evento ${eventId} não é mais o último — ignorando`);
    return;
  }

  // Verifica se o lead ainda tem tag "IA"
  if (!hasTag(leadId, 'IA')) {
    console.debug(`[ai-conv] lead ${leadId}: sem tag IA — ignorando`);
    return;
  }

  // ── Fase de merge (antes da conversa) ──────────────────────────────────────
  // Processa sugestões de merge pendentes antes de gerar a resposta ao lead.
  // • same_identifier → auto-merge determinístico (sem IA)
  // • demais razões   → terceira chamada de IA analisa os dois leads e decide
  // Após um merge aceito, a conversa continua com o lead vencedor.
  let activeLeadId = leadId;
  if (genai) {
    const suggestions = listMergeSuggestions(leadId);
    for (const sugg of suggestions) {
      if (sugg.reason === 'same_identifier') {
        // Auto-merge: identificadores idênticos são determinísticos, sem necessidade de IA
        try {
          const { winnerId } = executeMerge(sugg.id);
          console.info(`[ai-conv] lead ${leadId}: auto-merge #${sugg.id} → winner=${winnerId}`);
          if (winnerId !== activeLeadId) activeLeadId = winnerId;
        } catch (err) {
          console.warn(`[ai-conv] lead ${leadId}: auto-merge #${sugg.id} falhou:`, err.message);
        }
      } else {
        // Merge por IA: analisa contexto completo dos dois leads antes de decidir
        const winnerId = await runAIMergeDecision(sugg);
        if (winnerId && winnerId !== activeLeadId) activeLeadId = winnerId;
      }
    }
  }
  // ──────────────────────────────────────────────────────────────────────────

  // Passa o source do evento confirmado para evitar race condition com outros canais
  await runAIConversation(activeLeadId, eventId, { channel: lastEvent.source });
}

async function runAIConversation(leadId, eventId, { channel: forcedChannel } = {}) {
  logEvent({ leadId, eventId, step: 'ai_conversation', status: 'started' });
  console.info(`[ai-conv] lead ${leadId}: iniciando ciclo de IA`);

  try {
    const lead         = getLeadById(leadId);
    const messages     = listMessages(leadId);
    const notes        = listNotes(leadId);
    const identifiers  = listIdentifiers(leadId);
    const activities   = listActivities(leadId);
    const mergeSuggs   = listMergeSuggestions(leadId);

    if (!lead || lead.merged_into) {
      logEvent({ leadId, eventId, step: 'ai_conversation', status: 'skipped', detail: { reason: 'lead_not_found_or_merged' } });
      return;
    }

    // Monta contexto do lead para injetar no system prompt
    const leadContext = buildLeadContext({ lead, identifiers, activities, mergeSuggs, notes });

    // Prompt específico por canal: email usa ai_prompt_email, demais usam ai_prompt
    const promptKey = forcedChannel === 'email' ? 'ai_prompt_email' : 'ai_prompt';
    const rawPrompt = getSetting(promptKey) || getSetting('ai_prompt') || 'Você é um assistente de atendimento jurídico.';
    const systemInstruction = rawPrompt.replace('{{LEAD_CONTEXT}}', leadContext);

    // Monta o histórico de mensagens para a IA
    // Mensagens inbound → role 'user', outbound (não-nota) → role 'model'
    // Notas internas são omitidas do histórico enviado à IA
    const contents = buildContents(messages);

    if (!genai) {
      console.warn('[ai-conv] GEMINI_API_KEY não configurada — IA de conversa desativada');
      logEvent({ leadId, eventId, step: 'ai_conversation', status: 'skipped', detail: { reason: 'no_api_key' } });
      return;
    }

    const model = genai.getGenerativeModel({
      model: 'gemini-flash-lite-latest',
      systemInstruction,
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: SchemaType.OBJECT,
          required: ['resposta', 'operacoes'],
          properties: {
            resposta: { type: SchemaType.STRING, nullable: true },
            operacoes: {
              type: SchemaType.ARRAY,
              items: {
                type: SchemaType.OBJECT,
                required: ['tipo', 'data', 'hora'],
                properties: {
                  tipo:        { type: SchemaType.STRING },
                  campos:      { type: SchemaType.OBJECT, nullable: true },
                  titulo:      { type: SchemaType.STRING, nullable: true },
                  descricao:   { type: SchemaType.STRING, nullable: true },
                  prazo:       { type: SchemaType.STRING, nullable: true, description: 'ISO datetime: YYYY-MM-DDTHH:MM:00' },
                  prioridade:  { type: SchemaType.STRING, nullable: true },
                  id:          { type: SchemaType.INTEGER, nullable: true },
                  data:        { type: SchemaType.STRING, description: 'Obrigatório para CriarEvento. Formato YYYY-MM-DD extraído da conversa. Exemplo: 2026-05-07' },
                  hora:        { type: SchemaType.STRING, description: 'Obrigatório para CriarEvento. Formato HH:MM extraído da conversa. Exemplo: 10:00' },
                  notas:       { type: SchemaType.STRING, nullable: true },
                  status:      { type: SchemaType.STRING, nullable: true },
                  motivo:      { type: SchemaType.STRING, nullable: true },
                  conteudo:    { type: SchemaType.STRING, nullable: true },
                  sugestao_id: { type: SchemaType.INTEGER, nullable: true },
                  acao:        { type: SchemaType.STRING, nullable: true },
                },
              },
            },
          },
        },
        maxOutputTokens: 1000,
        temperature: 0.7,
      },
    });

    // Adiciona instrução de formato ao último turno do usuário para garantir JSON
    const contentsWithFormat = injectFormatInstruction(contents);

    const result = await model.generateContent({ contents: contentsWithFormat });
    const rawText = result.response.text();

    const parsed = parseAIResponse(rawText);
    if (!parsed) {
      console.error('[ai-conv] resposta da IA inválida:', rawText.slice(0, 200));
      logEvent({ leadId, eventId, step: 'ai_conversation', status: 'failed', detail: { error: 'invalid_ai_response' } });
      broadcast('pipeline.failed', { leadId, eventId, step: 'ai_conversation', error: 'invalid_ai_response' });
      return;
    }

    const ops = parsed.operacoes || [];
    console.info(`[ai-conv] lead ${leadId}: resposta recebida — resposta:${!!parsed.resposta} operacoes:${ops.length} tipos:[${ops.map(o => o.tipo).join(',')}]`);

    // Executa operações antes de enviar a mensagem
    await executeOperations(leadId, eventId, lead, ops);

    // Envia a resposta ao lead
    if (parsed.resposta) {
      const phone = identifiers.find(i => i.kind === 'phone')?.value || null;
      // Canal determinado pelo forcedChannel (passado pelo caller) — fonte confiável,
      // evita race condition entre ciclos WA e email concorrentes.
      const outChannel = forcedChannel || null;

      // Se o lead foi absorvido por um merge durante executeOperations, usar o leadId
      // do vencedor no broadcast — o painel já removeu o mapeamento do absorvido.
      const currentLead = getLeadById(leadId);
      const broadcastLeadId = currentLead?.merged_into || leadId;
      console.info(`[ai-conv] broadcast message.created leadId=${broadcastLeadId} (original=${leadId}) outChannel=${outChannel}`);

      createMessage({
        leadId: broadcastLeadId,
        direction: 'outbound',
        author: 'ia',
        content: parsed.resposta,
      });
      broadcast('message.created', { leadId: broadcastLeadId, direction: 'outbound', author: 'ia', content: parsed.resposta, channel: outChannel });

      if (forcedChannel === 'whatsapp' && phone) {
        try {
          await sendWhatsAppText(phone, parsed.resposta);
        } catch (err) {
          console.warn('[ai-conv] falha ao enviar WhatsApp:', err.message);
        }
      }

      if (forcedChannel === 'instagram') {
        const psid = identifiers.find(i => i.kind === 'instagram_psid')?.value || null;
        if (psid) {
          try {
            await sendInstagramText(psid, parsed.resposta);
          } catch (err) {
            console.warn('[ai-conv] falha ao enviar Instagram:', err.message);
          }
        }
      }

      if (forcedChannel === 'email') {
        const toEmail = identifiers.find(i => i.kind === 'email')?.value || null;
        const triggerEvent = getEventById(eventId);
        const originalSubject = triggerEvent?.data?.raw?.subject || null;
        if (toEmail) {
          try {
            await sendEmailReply({ to: toEmail, subject: originalSubject, text: parsed.resposta });
          } catch (err) {
            console.warn('[ai-conv] falha ao enviar e-mail:', err.message);
          }
        }
      }
    }

    logEvent({ leadId, eventId, step: 'ai_conversation', status: 'success', detail: { operacoes: parsed.operacoes?.length ?? 0 } });
  } catch (err) {
    console.error('[ai-conv] erro:', err);
    logEvent({ leadId, eventId, step: 'ai_conversation', status: 'failed', detail: { error: err.message } });
    broadcast('pipeline.failed', { leadId, eventId, step: 'ai_conversation', error: err.message });
  }
}

async function executeOperations(leadId, eventId, lead, operacoes) {
  // Garante que EnviarParaCRM sempre roda antes de AtualizarStatusCRM,
  // independente da ordem retornada pela IA.
  const sorted = [
    ...operacoes.filter(op => op.tipo === 'EnviarParaCRM'),
    ...operacoes.filter(op => op.tipo !== 'EnviarParaCRM'),
  ];
  for (const op of sorted) {
    try {
      switch (op.tipo) {

        case 'AtualizarLead': {
          const updated = updateLead(leadId, op.campos || {});
          broadcast('lead.updated', { leadId, lead: updated });
          console.debug(`[ai-conv] AtualizarLead lead ${leadId}:`, op.campos);
          break;
        }

        case 'CriarAtividade': {
          const dueAt = op.prazo || new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
          const priorityMap = { alta: 'high', normal: 'normal', baixa: 'low', high: 'high', low: 'low' };
          const priority = priorityMap[op.prioridade] || 'normal';
          const act = createActivity({
            leadId,
            title: op.titulo || 'Atividade criada pela IA',
            description: op.descricao || null,
            dueAt,
            priority,
          });
          broadcast('activity.created', { activity: act, leadId });
          console.debug(`[ai-conv] CriarAtividade lead ${leadId}: ${act.id}`);
          // Também envia para o CRM mock se o lead já estiver registrado lá
          const freshForActivity = getLeadById(leadId);
          if (freshForActivity?.crm_external_id) {
            dispatchCrmActivity({
              externalLeadId: freshForActivity.crm_external_id,
              leadName: freshForActivity.name,
              type: 'meeting',
              description: op.titulo || op.descricao || 'Atividade agendada',
            }).catch(err => console.warn('[ai-conv] dispatchCrmActivity falhou:', err.message));
          }
          break;
        }

        case 'AtualizarAtividade': {
          const act = updateActivity(op.id, op.campos || {});
          broadcast('activity.updated', { activity: act, leadId });
          console.debug(`[ai-conv] AtualizarAtividade ${op.id}:`, op.campos);
          break;
        }

        case 'TransferirParaHumano': {
          removeTag(leadId, 'IA');
          const updated = updateLead(leadId, { status: 'aguardando_humano' });
          broadcast('lead.transferred_to_human', {
            leadId,
            lead: updated,
            motivo: op.motivo || null,
          });
          console.info(`[ai-conv] TransferirParaHumano lead ${leadId}:`, op.motivo);
          break;
        }

        case 'EnviarParaCRM': {
          const freshLead   = getLeadById(leadId);
          const acts        = listActivities(leadId);
          const identifiers = listIdentifiers(leadId);
          const phone       = identifiers.find(i => i.kind === 'phone')?.value || '';
          const lastEvent   = getLastMessageEvent(leadId);
          await dispatch({
            lead: { ...freshLead, phone, source: lastEvent?.source || 'unknown' },
            activity: acts[0] || null,
          });
          console.info(`[ai-conv] EnviarParaCRM lead ${leadId}`);
          break;
        }

        case 'CriarEvento': {
          if (!op.titulo || !op.data) { console.warn('[ai-conv] CriarEvento sem titulo/data — ignorado'); break; }
          const freshLead = getLeadById(leadId);
          await dispatchCrmEvent({
            leadId,
            externalId: freshLead?.crm_external_id || null,
            leadName: freshLead?.name || null,
            title: op.titulo,
            date: op.data,
            time: op.hora || '09:00',
            notes: op.notas || null,
          });
          console.info(`[ai-conv] CriarEvento lead ${leadId}: ${op.titulo} em ${op.data}`);
          break;
        }

        case 'AtualizarStatusCRM': {
          if (!op.status) { console.warn('[ai-conv] AtualizarStatusCRM sem status — ignorado'); break; }
          const freshLead   = getLeadById(leadId);
          const identifiers = listIdentifiers(leadId);
          const phone       = identifiers.find(i => i.kind === 'phone')?.value || '';
          await updateCrmStatus({ ...freshLead, phone }, op.status);
          console.info(`[ai-conv] AtualizarStatusCRM lead ${leadId} → ${op.status}`);
          break;
        }

        case 'TomarNota': {
          createNote({ leadId, content: op.conteudo || '' });
          // Notas são internas — broadcast separado de message.created para não vazar para canais externos.
          broadcast('nota.created', { leadId, content: op.conteudo });
          console.debug(`[ai-conv] TomarNota lead ${leadId}`);
          break;
        }

        case 'ResolverMerge': {
          if (op.acao === 'aceitar') {
            executeMerge(op.sugestao_id);
          } else {
            rejectMerge(op.sugestao_id);
          }
          console.info(`[ai-conv] ResolverMerge ${op.sugestao_id} → ${op.acao}`);
          break;
        }

        default:
          console.warn(`[ai-conv] operação desconhecida: ${op.tipo}`);
      }
    } catch (err) {
      console.error(`[ai-conv] erro ao executar operação ${op.tipo}:`, err.message);
    }
  }
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

/**
 * Monta o contexto completo de um lead para a chamada de decisão de merge.
 * Inclui identificadores, histórico de mensagens (até 30), notas e atividades.
 */
function buildLeadContextForMerge(leadId) {
  const lead = getLeadById(leadId);
  if (!lead) return `Lead #${leadId}: não encontrado`;

  const identifiers = listIdentifiers(leadId);
  const messages    = listMessages(leadId);
  const notes       = listNotes(leadId);
  const activities  = listActivities(leadId);

  const idStr  = identifiers.map(i => `${i.kind}: ${i.value}`).join(', ') || 'nenhum';
  const msgStr = messages.length
    ? messages.slice(-30).map(m => {
        const dir = m.direction === 'inbound' ? '←' : '→';
        const who = m.direction === 'inbound' ? 'Lead' : 'Atendente/IA';
        return `  ${dir} [${who}]: ${m.content}`;
      }).join('\n')
    : '  (sem mensagens)';
  const notesStr = notes.length
    ? notes.map(n => `  - ${n.content}`).join('\n')
    : '  (sem notas)';
  const actStr = activities.length
    ? activities.map(a => `  [${a.status}] ${a.title}`).join('\n')
    : '  (sem atividades)';

  return [
    `Lead #${leadId}`,
    `Nome: ${lead.name || '(desconhecido)'}`,
    `Status: ${lead.status}`,
    `Tipo jurídico: ${lead.legal_type || '(não classificado)'}`,
    `Temperatura: ${lead.temperature || '(não classificado)'}`,
    `Identificadores: ${idStr}`,
    `Raciocínio da IA: ${lead.ai_reasoning || '(nenhum)'}`,
    `Conversa (últimas 30 mensagens):`,
    msgStr,
    `Notas internas:`,
    notesStr,
    `Atividades:`,
    actStr,
  ].join('\n');
}

/**
 * Terceira chamada de IA: analisa dois leads e decide se devem ser fundidos.
 * Retorna o winnerId se o merge foi aceito e executado, ou null caso contrário.
 */
async function runAIMergeDecision(suggestion) {
  const { id: suggestionId, lead_a_id, lead_b_id, reason, reason_detail } = suggestion;
  console.info(`[ai-merge] sugestão #${suggestionId}: analisando merge lead ${lead_a_id} ↔ lead ${lead_b_id} (motivo: ${reason})`);

  try {
    const contextA = buildLeadContextForMerge(lead_a_id);
    const contextB = buildLeadContextForMerge(lead_b_id);

    const prompt = [
      AI_MERGE_DECISION_SCHEMA,
      '',
      '=== LEAD A ===',
      contextA,
      '',
      '=== LEAD B ===',
      contextB,
      '',
      `Motivo da sugestão de merge: ${reason}`,
      reason_detail ? `Detalhe: ${JSON.stringify(reason_detail)}` : null,
    ].filter(Boolean).join('\n');

    const model = genai.getGenerativeModel({
      model: 'gemini-flash-lite-latest',
      generationConfig: {
        responseMimeType: 'application/json',
        maxOutputTokens: 300,
        temperature: 0.2,
      },
    });

    const result = await model.generateContent(prompt);
    const rawText = result.response.text();

    let parsed = null;
    try {
      const match = rawText.match(/\{[\s\S]*\}/);
      if (match) parsed = JSON.parse(match[0]);
    } catch {
      // ignora erro de parse — mantém pendente
    }

    if (!parsed || !['aceitar', 'rejeitar'].includes(parsed.decisao)) {
      console.warn(`[ai-merge] sugestão #${suggestionId}: resposta inválida — sugestão mantida pendente`, rawText.slice(0, 200));
      return null;
    }

    console.info(`[ai-merge] sugestão #${suggestionId}: decisão="${parsed.decisao}" — ${parsed.motivo}`);

    if (parsed.decisao === 'aceitar') {
      const { winnerId, absorbedId } = executeMerge(suggestionId);
      broadcast('lead.merge_ai_accepted', { suggestionId, motivo: parsed.motivo, winnerId, absorbedId });
      return winnerId;
    } else {
      rejectMerge(suggestionId);
      broadcast('lead.merge_ai_rejected', { suggestionId, motivo: parsed.motivo, lead_a_id, lead_b_id });
      return null;
    }
  } catch (err) {
    console.error(`[ai-merge] sugestão #${suggestionId}: erro:`, err.message);
    return null;
  }
}

function buildLeadContext({ lead, identifiers, activities, mergeSuggs, notes = [] }) {
  const idStr = identifiers.map(i => `${i.kind}: ${i.value}`).join(', ') || 'nenhum';
  const actStr = activities.length
    ? activities.map(a => `[${a.id}] ${a.title} (${a.status}, prazo: ${a.due_at})`).join('\n')
    : 'nenhuma';
  const notesStr = notes.length
    ? notes.map(n => `- ${n.content}`).join('\n')
    : 'nenhuma';

  let mergeStr = 'nenhuma';
  if (mergeSuggs.length) {
    mergeStr = mergeSuggs.map(s => {
      const otherId = s.lead_a_id === lead.id ? s.lead_b_id : s.lead_a_id;
      const other = getLeadById(otherId);
      const otherIds = listIdentifiers(otherId);
      const otherIdStr = otherIds.map(i => `${i.kind}: ${i.value}`).join(', ') || 'nenhum';
      const otherStatus = other?.status || '?';
      const otherName = other?.name || '(desconhecido)';
      return `[sugestão #${s.id}] motivo: ${s.reason} | outro lead: #${otherId} "${otherName}" | identificadores: ${otherIdStr} | status: ${otherStatus}`;
    }).join('\n');
  }

  return [
    `Nome: ${lead.name || '(desconhecido)'}`,
    `Status interno: ${lead.status}`,
    `No CRM: ${lead.crm_external_id ? `sim (id: ${lead.crm_external_id})` : 'não (use EnviarParaCRM para registrar)'}`,
    `Tipo jurídico: ${lead.legal_type || '(não classificado)'}`,
    `Temperatura: ${lead.temperature || '(não classificado)'}`,
    `Tags: ${(lead.tags || []).join(', ') || 'nenhuma'}`,
    `Identificadores: ${idStr}`,
    `Atividades:\n${actStr}`,
    `Notas internas (visíveis apenas para o sistema, nunca para o lead):\n${notesStr}`,
    `Sugestões de merge pendentes (use ResolverMerge para aceitar ou rejeitar):\n${mergeStr}`,
  ].join('\n');
}

function buildContents(messages) {
  // Filtra notas internas e agrupa mensagens consecutivas do mesmo papel
  const filtered = messages.filter(m => m.author !== 'nota');
  if (!filtered.length) return [];

  const contents = [];
  for (const msg of filtered) {
    const role = msg.direction === 'inbound' ? 'user' : 'model';
    const last = contents[contents.length - 1];
    if (last && last.role === role) {
      last.parts[0].text += '\n' + msg.content;
    } else {
      contents.push({ role, parts: [{ text: msg.content }] });
    }
  }
  return contents;
}

function injectFormatInstruction(contents) {
  const schema = AI_RESPONSE_SCHEMA(); // gera com data de hoje
  if (!contents.length) {
    return [{ role: 'user', parts: [{ text: schema }] }];
  }
  const copy = contents.map(c => ({ ...c, parts: [...c.parts] }));
  const last = copy[copy.length - 1];
  // Garante que o último turno seja do usuário antes de pedir resposta
  if (last.role === 'user') {
    copy[copy.length - 1] = {
      ...last,
      parts: [{ text: last.parts[0].text + '\n\n[INSTRUÇÃO INTERNA — NÃO MENCIONAR AO LEAD]\n' + schema }],
    };
  } else {
    copy.push({ role: 'user', parts: [{ text: '[INSTRUÇÃO INTERNA — NÃO MENCIONAR AO LEAD]\n' + schema }] });
  }
  return copy;
}

function parseAIResponse(text) {
  try {
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) return null;
    const parsed = JSON.parse(match[0]);
    if (typeof parsed !== 'object' || parsed === null) return null;

    const operacoes = Array.isArray(parsed.operacoes) ? parsed.operacoes : [];
    let resposta = parsed.resposta || null;

    // Safeguard: if the model duplicated note content into "resposta", null it out.
    // A genuine reply to the lead should never be identical to a TomarNota content.
    if (resposta) {
      const noteContents = operacoes
        .filter(op => op.tipo === 'TomarNota' && op.conteudo)
        .map(op => op.conteudo.trim());
      if (noteContents.some(c => c === resposta.trim())) {
        console.warn('[AI] resposta idêntica a TomarNota — descartando resposta visível ao lead.');
        resposta = null;
      }
    }

    return { resposta, operacoes };
  } catch {
    return null;
  }
}
