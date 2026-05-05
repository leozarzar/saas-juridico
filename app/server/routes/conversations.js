import { Router } from 'express';
import { listByLead } from '../repositories/messageRepo.js';

const router = Router();

router.get('/:id/conversation', (req, res) => {
  const id = parseInt(req.params.id, 10);
  res.json({ leadId: id, messages: listByLead(id) });
});

export default router;
