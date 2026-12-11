import { config } from './config.js';

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };
const threshold = LEVELS[config.LOG_LEVEL] ?? LEVELS.info;

const REDACT_KEYS = new Set([
  'password', 'currentPassword', 'newPassword', 'token', 'authorization',
  'cookie', 'set-cookie', 'secret', 'apiKey', 'key', 'sessionSecret',
]);

function redact(value, depth = 0) {
  if (depth > 4 || value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.slice(0, 20).map((item) => redact(item, depth + 1));
  const out = {};
  for (const [key, item] of Object.entries(value)) {
    out[key] = REDACT_KEYS.has(key) ? '[redacted]' : redact(item, depth + 1);
  }
  return out;
}

function write(level, message, fields = {}) {
  if (LEVELS[level] < threshold) return;
  const line = {
    ts: new Date().toISOString(),
    level,
    msg: String(message).slice(0, 500),
    ...redact(fields),
  };
  const target = level === 'error' ? console.error : console.log;
  target(JSON.stringify(line));
}

export const logger = {
  debug: (message, fields) => write('debug', message, fields),
  info: (message, fields) => write('info', message, fields),
  warn: (message, fields) => write('warn', message, fields),
  error: (message, fields) => write('error', message, fields),
  child(base) {
    return {
      debug: (m, f) => write('debug', m, { ...base, ...f }),
      info: (m, f) => write('info', m, { ...base, ...f }),
      warn: (m, f) => write('warn', m, { ...base, ...f }),
      error: (m, f) => write('error', m, { ...base, ...f }),
    };
  },
};
