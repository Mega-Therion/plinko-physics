import express from 'express';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { logger } from './logger.js';
import { AppError, errors } from './errors.js';
import { attachSession } from './auth.js';
import { apiLimiter, csrf, ensureCsrfCookie, requestContext, securityHeaders } from './security.js';
import { inc } from './metrics.js';
import authRoutes from './routes/auth.js';
import orgRoutes from './routes/orgs.js';
import workspaceRoutes from './routes/workspaces.js';
import apiKeyRoutes from './routes/api-keys.js';
import billingRoutes, { stripeWebhook } from './routes/billing.js';
import agentRoutes from './routes/agent.js';
import healthRoutes from './routes/health.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(ROOT, '..', 'public');

const PAGES = {
  '/': 'saas/landing.html',
  '/login': 'saas/login.html',
  '/signup': 'saas/signup.html',
  '/dashboard': 'saas/dashboard.html',
  '/settings': 'saas/settings.html',
  '/billing': 'saas/billing.html',
};

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.TRUST_PROXY);

  app.use(requestContext);
  app.use((req, _res, next) => { req.log = logger.child({ requestId: req.id }); next(); });
  app.use(securityHeaders());
  app.use(compression());
  app.use(cookieParser());
  app.use(attachSession);
  app.use(ensureCsrfCookie);

  // Stripe needs the raw body for signature verification, so it is mounted
  // before the JSON parser.
  app.post('/api/webhooks/stripe', express.raw({ type: '*/*', limit: '1mb' }), stripeWebhook);

  app.use('/api', express.json({ limit: '512kb' }), csrf, apiLimiter);

  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/org', orgRoutes);
  app.use('/api/v1/workspaces', workspaceRoutes);
  app.use('/api/v1/api-keys', apiKeyRoutes);
  app.use('/api/v1/billing', billingRoutes);
  app.use('/api/v1/agent', agentRoutes);
  app.use('/', healthRoutes);

  app.use('/api', (_req, _res, next) => next(errors.notFound('Unknown API route.')));

  // Authenticated product pages redirect to sign-in instead of rendering.
  const protectedPages = new Set(['/lab', '/dashboard', '/settings', '/billing']);
  app.get('/lab', (req, res, next) => {
    if (!req.user) return res.redirect('/login?next=%2Flab');
    res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
  });

  for (const [route, file] of Object.entries(PAGES)) {
    app.get(route, (req, res, next) => {
      if (protectedPages.has(route) && !req.user) {
        return res.redirect(`/login?next=${encodeURIComponent(route)}`);
      }
      res.sendFile(path.join(PUBLIC_DIR, file));
    });
  }

  // The lab is only served through the authenticated /lab route.
  app.get('/index.html', (_req, res) => res.redirect('/lab'));

  app.use(express.static(PUBLIC_DIR, {
    index: false,
    maxAge: config.isProduction ? '1h' : 0,
    setHeaders(res, filePath) {
      if (filePath.endsWith('.html')) res.setHeader('cache-control', 'no-cache');
      res.setHeader('x-content-type-options', 'nosniff');
    },
  }));
  app.use((_req, res) => {
    res.status(404).type('text/plain').send('Not found');
  });

  // Central error handler: log once, never leak stack traces to clients.
  app.use((error, req, res, _next) => {
    const status = error instanceof AppError ? error.status : Number(error.status) || 500;
    if (status >= 500) {
      inc('errors_5xx');
      (req.log || logger).error('request failed', { requestId: req.id, path: req.path, error: error.message, stack: config.isProduction ? undefined : error.stack });
    } else {
      inc('errors_4xx');
    }
    if (res.headersSent) return res.end();
    const body = {
      error: {
        code: error.code || (status >= 500 ? 'internal_error' : 'request_error'),
        message: status >= 500 && config.isProduction ? 'Internal server error.' : error.message,
        requestId: req.id,
      },
    };
    if (error.details) body.error.details = error.details;
    res.status(status).json(body);
  });

  return app;
}

export { PUBLIC_DIR };
