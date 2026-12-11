import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { randomUUID } from 'node:crypto';
import { config } from './config.js';
import { CSRF_COOKIE, csrfCookieOptions } from './auth.js';
import { errors } from './errors.js';

export function requestContext(req, res, next) {
  req.id = req.headers['x-request-id'] || randomUUID();
  res.setHeader('x-request-id', req.id);
  const started = process.hrtime.bigint();
  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - started) / 1e6;
    req.log?.info?.('request', {
      requestId: req.id,
      method: req.method,
      path: req.path,
      status: res.statusCode,
      durationMs: Math.round(ms),
      ip: req.ip,
      userId: req.user?.id,
    });
  });
  next();
}

function previewFrameAncestors() {
  if (config.previewMode && config.previewHostSuffix) {
    // The sandbox preview embeds the app in an iframe served from the port host.
    return ["'self'", `https://*.${config.previewHostSuffix}`];
  }
  return ["'none'"];
}

export function securityHeaders() {
  return helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"],
        // The lab ships an inline module and stylesheet; Matter.js and fonts
        // are loaded from their public CDNs.
        scriptSrc: ["'self'", "'unsafe-inline'", 'https://cdnjs.cloudflare.com'],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:'],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: previewFrameAncestors(),
        upgradeInsecureRequests: config.isProduction ? [] : null,
      },
    },
    crossOriginEmbedderPolicy: false,
    crossOriginOpenerPolicy: { policy: 'same-origin' },
    crossOriginResourcePolicy: { policy: 'same-site' },
    referrerPolicy: { policy: 'no-referrer' },
    hsts: config.isProduction ? { maxAge: 31_536_000, includeSubDomains: true, preload: true } : false,
  });
}

export const apiLimiter = rateLimit({
  windowMs: 60_000,
  limit: 300,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => req.user?.id || req.ip,
  handler: (_req, _res, next) => next(errors.tooMany()),
});

export const loginLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => `${req.ip}:${String(req.body?.email || '').toLowerCase()}`,
  handler: (_req, _res, next) => next(errors.tooMany('Too many sign-in attempts. Wait 15 minutes and try again.')),
});

export const signupLimiter = rateLimit({
  windowMs: 60 * 60_000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (_req, _res, next) => next(errors.tooMany('Too many accounts created from this address.')),
});

// Issue the readable CSRF cookie on any request that lacks it, so forms can
// read it before their first API call.
export function ensureCsrfCookie(req, res, next) {
  if (!req.cookies?.[CSRF_COOKIE]) {
    const token = randomUUID().replace(/-/g, '') + randomUUID().replace(/-/g, '');
    res.cookie(CSRF_COOKIE, token, csrfCookieOptions(req));
    req.cookies = req.cookies || {};
    req.cookies[CSRF_COOKIE] = token;
  }
  next();
}

// Double-submit CSRF: the readable cookie is issued on page load and every
// state-changing API request must echo it in x-csrf-token. SameSite=Lax
// cookies already block cross-site form posts; this closes the gap for
// scripted cross-origin requests.
export function csrf(req, res, next) {
  ensureCsrfCookie(req, res, () => {});
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  // Bearer-token API clients (agents) cannot be driven by a browser's cookies,
  // so CSRF does not apply to them.
  const bearer = /^Bearer\s+\S+/.test(String(req.headers.authorization || ''));
  if (bearer && !req.cookies?.sl_sid) return next();
  const cookieToken = req.cookies?.[CSRF_COOKIE];
  const headerToken = req.headers['x-csrf-token'];
  if (!cookieToken || !headerToken || cookieToken !== headerToken) {
    return next(errors.forbidden('Missing or invalid CSRF token.'));
  }
  next();
}
