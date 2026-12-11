import { Router } from 'express';
import { ping } from '../db.js';
import { config } from '../config.js';
import { renderMetrics } from '../metrics.js';

const router = Router();

// Liveness: the process is up. No dependencies are touched.
router.get('/healthz', (_req, res) => {
  res.json({ ok: true, version: '1.0.0', env: config.NODE_ENV, uptimeSeconds: Math.floor(process.uptime()) });
});

// Readiness: the database answers, so the app can serve traffic.
router.get('/readyz', async (_req, res) => {
  try {
    const latencyMs = await ping();
    res.json({ ok: true, database: { ok: true, latencyMs } });
  } catch (error) {
    res.status(503).json({ ok: false, database: { ok: false, error: error.message } });
  }
});

router.get('/metrics', (_req, res) => {
  res.type('text/plain; version=0.0.4').send(renderMetrics());
});

export default router;
