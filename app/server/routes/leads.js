import { Router } from 'express';
import { z } from 'zod';
import { listLeads, getLeadById, getStats } from '../repositories/leadRepo.js';
import { listByLead as listMessages } from '../repositories/messageRepo.js';
import { listByLead as listActivities } from '../repositories/activityRepo.js';
import { listByLead as listEventLogs } from '../repositories/eventLogRepo.js';
import { listByLead as listEvents, countByLead as countEvents } from '../repositories/eventRepo.js';
import { listByLead as listIdentifiers } from '../repositories/identifierRepo.js';
import { listByLead as listSuggestions } from '../repositories/mergeSuggestionRepo.js';
import { listByLead as listNotes } from '../repositories/noteRepo.js';
import { addTag, removeTag, getTagsByLead } from '../repositories/tagRepo.js';
import { ingestEvent } from '../services/ingestion.js';
import { validateSourceKey } from '../repositories/connectionRepo.js';

const router = Router();

const leadSchema = z.object({
  name: z.string().min(1).max(200),
  phone: z.string().min(5).max(40).optional().nullable(),
  email: z.string().email().max(200).optional().nullable(),
  message: z.string().max(5000).optional().nullable(),
  source: z.string().max(100).optional().nullable(),
  sourceKey: z.string().optional(),
  submittedAt: z.string().datetime().optional(),
});

router.post('/', async (req, res) => {
  const parsed = leadSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'invalid_payload', issues: parsed.error.issues });
  }

  const rawKey = req.headers['x-source-key'] || parsed.data.sourceKey;
  let resolvedSource = parsed.data.source || 'form';

  if (rawKey) {
    const keyRow = validateSourceKey(rawKey);
    if (!keyRow) {
      return res.status(401).json({ error: 'invalid_source_key' });
    }
    resolvedSource = keyRow.source_tag;
  }

  const identifiers = [];
  if (parsed.data.phone) identifiers.push({ kind: 'phone', value: parsed.data.phone });
  if (parsed.data.email) identifiers.push({ kind: 'email', value: parsed.data.email });

  const result = await ingestEvent({
    source: resolvedSource,
    identifiers,
    name: parsed.data.name,
    content: parsed.data.message || '',
    raw: parsed.data,
    occurredAt: parsed.data.submittedAt,
  });

  res.status(202).json({
    id: result.lead.id,
    eventId: result.event.id,
    isNew: result.isNew,
    mergeSuggestions: result.mergeSuggestions.length,
    status: 'received',
    message: 'Lead em processamento',
  });
});

router.get('/stats/summary', (req, res) => {
  res.json(getStats());
});

router.get('/', (req, res) => {
  const { status, temperature, legalType, page, limit } = req.query;
  const result = listLeads({
    status,
    temperature,
    legalType,
    page: page ? parseInt(page, 10) : 1,
    limit: limit ? parseInt(limit, 10) : 50,
  });

  const enriched = result.rows.map(lead => ({
    ...lead,
    identifiers: listIdentifiers(lead.id),
    eventCount: countEvents(lead.id),
  }));

  res.json({ ...result, rows: enriched });
});

router.get('/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);
  const lead = getLeadById(id);
  if (!lead) return res.status(404).json({ error: 'not_found' });
  res.json({
    lead,
    identifiers: listIdentifiers(id),
    events: listEvents(id),
    messages: listMessages(id),
    notes: listNotes(id),
    activities: listActivities(id),
    eventLogs: listEventLogs(id),
    mergeSuggestions: listSuggestions(id),
  });
});

router.post('/:id/tags', (req, res) => {
  const id = parseInt(req.params.id, 10);
  const { tag } = req.body;
  if (!tag || typeof tag !== 'string' || !tag.trim()) {
    return res.status(400).json({ error: 'tag is required' });
  }
  addTag(id, tag.trim());
  res.json({ ok: true, tags: getTagsByLead(id) });
});

router.delete('/:id/tags/:tag', (req, res) => {
  const id = parseInt(req.params.id, 10);
  removeTag(id, req.params.tag);
  res.json({ ok: true, tags: getTagsByLead(id) });
});

export default router;
