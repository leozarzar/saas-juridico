import { Router } from 'express';
import { listByStatus } from '../repositories/mergeSuggestionRepo.js';
import { executeMerge, rejectMerge } from '../services/mergeService.js';

const router = Router();

router.get('/', (req, res) => {
  const status = req.query.status || 'pending';
  res.json({ suggestions: listByStatus(status) });
});

router.post('/:id/accept', (req, res) => {
  const id = parseInt(req.params.id, 10);
  try {
    const result = executeMerge(id);
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

router.post('/:id/reject', (req, res) => {
  const id = parseInt(req.params.id, 10);
  try {
    const suggestion = rejectMerge(id);
    res.json({ ok: true, suggestion });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

export default router;
