import { createApp } from './app.js';
import { config } from './config.js';
import { logger } from './logger.js';
import { migrate } from './migrate.js';
import { closePool, ping, query } from './db.js';

async function waitForDatabase(attempts = 30) {
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const latency = await ping();
      logger.info('database ready', { latencyMs: latency, attempt });
      return;
    } catch (error) {
      if (attempt === attempts) throw error;
      logger.warn('database not ready, retrying', { attempt, error: error.message });
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }
}

const app = createApp();
let server;

async function start() {
  await waitForDatabase();
  await migrate();
  server = app.listen(config.PORT, config.HOST, () => {
    logger.info('server listening', { host: config.HOST, port: config.PORT, env: config.NODE_ENV, billingEnabled: config.stripe.enabled });
  });
  server.requestTimeout = 30_000;
  server.headersTimeout = 35_000;

  // Expired sessions are cheap to prune and never need to linger.
  const sessionSweep = setInterval(() => {
    query('DELETE FROM sessions WHERE expires_at < now()').catch(() => {});
  }, 60 * 60 * 1000);
  sessionSweep.unref();
}

async function shutdown(signal) {
  logger.info('shutting down', { signal });
  const force = setTimeout(() => { logger.error('forced shutdown'); process.exit(1); }, 10_000);
  force.unref();
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await closePool().catch(() => {});
  clearTimeout(force);
  process.exit(0);
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('unhandledRejection', (reason) => logger.error('unhandled rejection', { error: String(reason) }));

start().catch((error) => {
  logger.error('failed to start', { error: error.message, stack: error.stack });
  process.exit(1);
});
