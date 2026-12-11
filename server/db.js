import pg from 'pg';
import { config } from './config.js';

const { Pool, types } = pg;

// Return BIGSERIAL ids and counts as JS numbers, keep timestamps as Date.
types.setTypeParser(20, (value) => Number.parseInt(value, 10));

export const pool = new Pool({
  connectionString: config.DATABASE_URL,
  max: config.DB_POOL_MAX,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
  application_name: 'spectral-saas',
  statement_timeout: 15_000,
  query_timeout: 15_000,
});

pool.on('error', (error) => {
  // Idle client errors must not crash the process; the pool recovers itself.
  console.error(JSON.stringify({ ts: new Date().toISOString(), level: 'error', msg: 'idle postgres client error', error: error.message }));
});

export function query(text, params) {
  return pool.query(text, params);
}

export async function tx(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch { /* connection already broken */ }
    throw error;
  } finally {
    client.release();
  }
}

export async function ping() {
  const started = Date.now();
  await pool.query('SELECT 1');
  return Date.now() - started;
}

export async function closePool() {
  await pool.end();
}
