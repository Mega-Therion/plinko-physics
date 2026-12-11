import { randomBytes } from 'node:crypto';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().min(1).default('0.0.0.0'),
  PORT: z.coerce.number().int().min(1).max(65535).default(8080),
  DATABASE_URL: z.string().min(1).default('postgres://spectral:spectral@db:5432/spectral'),
  SESSION_SECRET: z.string().min(32).optional(),
  SESSION_TTL_HOURS: z.coerce.number().int().min(1).max(24 * 365).default(720),
  COOKIE_SECURE: z.enum(['auto', 'always', 'never']).default('auto'),
  TRUST_PROXY: z.coerce.number().int().min(0).max(10).default(1),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  DB_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
  PUBLIC_SIGNUPS: z.enum(['true', 'false']).default('true'),
  APP_URL: z.string().url().optional(),
  STRIPE_SECRET_KEY: z.string().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),
  STRIPE_PRICE_PRO: z.string().optional(),
  STRIPE_PRICE_TEAM: z.string().optional(),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
  throw new Error(`Invalid environment configuration: ${issues}`);
}

const env = parsed.data;
const isProduction = env.NODE_ENV === 'production';

let sessionSecret = env.SESSION_SECRET;
if (!sessionSecret) {
  if (isProduction) throw new Error('SESSION_SECRET is required in production (at least 32 characters).');
  sessionSecret = randomBytes(32).toString('base64url');
}

export const config = {
  ...env,
  isProduction,
  isTest: env.NODE_ENV === 'test',
  sessionSecret,
  publicSignups: env.PUBLIC_SIGNUPS === 'true',
  appUrl: env.APP_URL || `http://localhost:${env.PORT}`,
  stripe: {
    secretKey: env.STRIPE_SECRET_KEY,
    webhookSecret: env.STRIPE_WEBHOOK_SECRET,
    prices: { pro: env.STRIPE_PRICE_PRO, team: env.STRIPE_PRICE_TEAM },
    get enabled() {
      return Boolean(env.STRIPE_SECRET_KEY && env.STRIPE_PRICE_PRO && env.STRIPE_PRICE_TEAM);
    },
  },
  previewMode: process.env.BASE44_PREVIEW_MODE === '1',
  previewHostSuffix: process.env.BASE44_PUBLIC_HOST_SUFFIX || '',
};

if (!env.SESSION_SECRET && !isProduction) {
  // A random per-boot secret is fine for local development but invalidates
  // sessions on restart, so make the operator aware without leaking the value.
  process.emitWarning('SESSION_SECRET is not set; using an ephemeral development secret.', 'ConfigWarning');
}
