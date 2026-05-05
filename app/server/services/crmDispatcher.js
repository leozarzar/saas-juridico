import { randomUUID } from 'node:crypto';
import { env } from '../config/env.js';
import { getOutbound } from '../repositories/connectionRepo.js';
import { updateLead } from '../repositories/leadRepo.js';
import { listByLead as listMessages } from '../repositories/messageRepo.js';
import { broadcast } from '../ws/broadcaster.js';

function summarize(messages) {
  const inbound = messages.filter(m => m.direction === 'inbound').map(m => m.content);
  return inbound.join(' | ') || '(sem respostas do lead)';
}

/**
 * Resolve a base URL do CRM.
 * Prioridade: connection outbound > CRM_BASE_URL > derivado do CRM_WEBHOOK_URL.
 */
function getCrmBaseUrl() {
  const outbound = getOutbound();
  if (outbound?.enabled && outbound?.url) {
    // outbound.url pode ser a URL base ou a URL completa do endpoint; normalizamos tirando /api/leads
    return outbound.url.replace(/\/api\/leads.*$/, '').replace(/\/$/, '');
  }
  if (env.CRM_BASE_URL) return env.CRM_BASE_URL.replace(/\/$/, '');
  if (env.CRM_WEBHOOK_URL) return env.CRM_WEBHOOK_URL.replace(/\/api\/leads.*$/, '').replace(/\/$/, '');
  return 'http://localhost:7003';
}

function getAccessToken() {
  const outbound = getOutbound();
  return outbound?.access_token || null;
}

async function crmFetch(path, method, body = null) {
  const base  = getCrmBaseUrl();
  const token = getAccessToken();
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${base}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`CRM responded ${res.status} on ${method} ${path}`);
  return res.json().catch(() => ({}));
}

const TEMP_TO_PROB = { quente: 'high', morno: 'mid', frio: 'low' };

/**
 * Envia ou atualiza o lead no CRM.
 * - Se o lead já tem crm_external_id → PATCH (atualiza dados)
 * - Caso contrário               → POST (cria, armazena o ID retornado)
 */
export async function dispatch({ lead, activity }) {
  const messages = listMessages(lead.id);
  const conversaResumida = summarize(messages);

  if (lead.crm_external_id) {
    // ── Atualização (lead já existe no CRM) ─────────────────────────────────
    const payload = {
      name: lead.name,
      email: lead.email,
      source: lead.source,
      probability: TEMP_TO_PROB[lead.temperature] || 'mid',
      legalType: lead.legal_type || null,
      phone: lead.phone || null,
      message: lead.message || null,
      conversaResumida,
    };
    try {
      await crmFetch(`/api/leads/${lead.crm_external_id}`, 'PATCH', payload);
    } catch (err) {
      throw new Error(`CRM update failed: ${err.message}`);
    }
    const updated = updateLead(lead.id, { crm_sent_at: new Date().toISOString() });
    broadcast('lead.updated_in_crm', { leadId: lead.id, externalId: lead.crm_external_id });
    console.info(`[crm] lead ${lead.id} atualizado no CRM (${lead.crm_external_id})`);
    return updated;
  }

  // ── Criação (primeira vez no CRM) ─────────────────────────────────────────
  const payload = {
    nome: lead.name,
    email: lead.email,
    origem: lead.source,
    temperatura: lead.temperature,
    tipo: lead.legal_type || null,
    telefone: lead.phone || null,
    mensagem: lead.message || null,
    conversaResumida,
    atividadeCriada: activity ? {
      titulo: activity.title,
      prazo: activity.due_at,
      prioridade: activity.priority,
    } : null,
  };

  let externalId;
  try {
    const data = await crmFetch('/api/leads', 'POST', payload);
    externalId = data.id || `MOCK-${randomUUID()}`;
  } catch (err) {
    throw new Error(`CRM dispatch failed: ${err.message}`);
  }

  const updated = updateLead(lead.id, {
    crm_sent_at: new Date().toISOString(),
    crm_external_id: externalId,
  });
  broadcast('lead.sent_to_crm', { leadId: lead.id, externalId, payload });
  console.info(`[crm] lead ${lead.id} criado no CRM → ${externalId}`);
  return updated;
}

/**
 * Atualiza apenas o status do lead no CRM via PATCH /api/leads/:id/status.
 * Se o lead ainda não foi enviado ao CRM, tenta o dispatch primeiro e então atualiza.
 */
export async function updateCrmStatus(lead, crmStatus) {
  let externalId = lead.crm_external_id;

  if (!externalId) {
    console.warn(`[crm] lead ${lead.id} sem crm_external_id — tentando dispatch antes de atualizar status`);
    try {
      const dispatched = await dispatch({ lead, activity: null });
      externalId = dispatched.crm_external_id;
    } catch (err) {
      console.error(`[crm] dispatch automático falhou para lead ${lead.id}:`, err.message);
      return;
    }
  }

  if (!externalId) return;

  try {
    await crmFetch(`/api/leads/${externalId}/status`, 'PATCH', { status: crmStatus });
    broadcast('lead.crm_status_changed', { leadId: lead.id, externalId, status: crmStatus });
    console.info(`[crm] status CRM lead ${lead.id} → ${crmStatus}`);
  } catch (err) {
    throw new Error(`CRM status update failed: ${err.message}`);
  }
}

/**
 * Cria uma atividade no CRM mock via POST /api/activities.
 * leadId deve ser o crm_external_id (ID do lead no CRM mock).
 */
export async function dispatchCrmActivity({ externalLeadId, leadName, type, description }) {
  if (!externalLeadId) {
    console.warn('[crm] dispatchCrmActivity sem externalLeadId — ignorado');
    return null;
  }
  const payload = {
    leadId: externalLeadId,
    leadName: leadName || null,
    type: type || 'meeting',
    description: description || '',
    timestamp: new Date().toISOString(),
  };
  try {
    const activity = await crmFetch('/api/activities', 'POST', payload);
    console.info(`[crm] atividade criada no CRM para lead ${externalLeadId}: "${type}"`);
    return activity;
  } catch (err) {
    throw new Error(`CRM activity creation failed: ${err.message}`);
  }
}

/**
 * Cria um evento de calendário no CRM mock via POST /api/events.
 */
export async function dispatchCrmEvent({ leadId, externalId, leadName, title, date, time, notes }) {
  const payload = {
    title,
    date,
    time: time || '09:00',
    notes: notes || null,
    leadId: externalId || null,
    leadName: leadName || null,
  };
  try {
    const event = await crmFetch('/api/events', 'POST', payload);
    broadcast('crm.event_created', { leadId, event });
    console.info(`[crm] evento criado no CRM para lead ${leadId}: "${title}" em ${date}`);
    return event;
  } catch (err) {
    throw new Error(`CRM event creation failed: ${err.message}`);
  }
}
