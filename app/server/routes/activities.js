import { Router } from 'express';
import { listAll } from '../repositories/activityRepo.js';

const router = Router();

router.get('/', (req, res) => {
  const { status } = req.query;
  res.json({ activities: listAll({ status }) });
});

export default router;
