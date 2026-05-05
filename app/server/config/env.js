import 'dotenv/config';

export const env = {
  PORT: parseInt(process.env.PORT || '3010', 10),
  DATABASE_PATH: process.env.DATABASE_PATH || './data/leads.db',
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || '',
  CRM_WEBHOOK_URL: process.env.CRM_WEBHOOK_URL || '',
  CRM_BASE_URL: process.env.CRM_BASE_URL || 'http://localhost:7003',
  NOISE_DUPLICATE_WINDOW_HOURS: parseInt(process.env.NOISE_DUPLICATE_WINDOW_HOURS || '24', 10),
  REPETITION_WINDOW_MINUTES: parseInt(process.env.REPETITION_WINDOW_MINUTES || '10', 10),
  LOG_LEVEL: process.env.LOG_LEVEL || 'info',
};
