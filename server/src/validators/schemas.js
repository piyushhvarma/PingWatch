const { z } = require('zod');

const httpUrl = z
  .string()
  .trim()
  .url('Must be a valid URL')
  .refine((u) => /^https?:\/\//i.test(u), 'Only http and https URLs are allowed');

const registerSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(60),
  email: z.string().trim().email('Enter a valid email'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(100),
});

const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email'),
  password: z.string().min(1, 'Password is required'),
});

const ALLOWED_INTERVALS = [30, 60, 300, 600];

const monitorFields = {
  name: z.string().trim().min(1, 'Name is required').max(80),
  url: httpUrl,
  intervalSec: z
    .number()
    .int()
    .refine((v) => ALLOWED_INTERVALS.includes(v), `Interval must be one of ${ALLOWED_INTERVALS.join(', ')} seconds`),
  timeoutMs: z.number().int().min(1000).max(30000),
  expectedStatus: z.number().int().min(100).max(599),
  webhookUrl: httpUrl.or(z.literal('')),
  active: z.boolean(),
};

const createMonitorSchema = z.object({
  name: monitorFields.name,
  url: monitorFields.url,
  intervalSec: monitorFields.intervalSec.default(60),
  timeoutMs: monitorFields.timeoutMs.default(10000),
  expectedStatus: monitorFields.expectedStatus.default(200),
  webhookUrl: monitorFields.webhookUrl.optional(),
});

const updateMonitorSchema = z
  .object(monitorFields)
  .partial()
  .refine((obj) => Object.keys(obj).length > 0, 'Send at least one field to update');

module.exports = {
  registerSchema,
  loginSchema,
  createMonitorSchema,
  updateMonitorSchema,
  ALLOWED_INTERVALS,
};
