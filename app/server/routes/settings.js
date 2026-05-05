import { Router } from 'express';
import { getSetting, setSetting } from '../repositories/settingsRepo.js';

const ALLOWED_KEYS = ['ai_prompt', 'ai_prompt_email'];

const router = Router();

router.get('/:key', (req, res) => {
  const { key } = req.params;
  if (!ALLOWED_KEYS.includes(key)) return res.status(404).json({ error: 'unknown_key' });
  const value = getSetting(key);
  res.json({ key, value: value ?? null });
});

router.put('/:key', (req, res) => {
  const { key } = req.params;
  if (!ALLOWED_KEYS.includes(key)) return res.status(404).json({ error: 'unknown_key' });
  const { value } = req.body;
  if (typeof value !== 'string') return res.status(400).json({ error: 'value must be a string' });
  const result = setSetting(key, value);
  res.json(result);
});

export default router;
