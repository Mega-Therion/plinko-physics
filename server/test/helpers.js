import { randomBytes } from 'node:crypto';

// Minimal cookie-aware HTTP client for integration tests.
export class TestClient {
  constructor(base) {
    this.base = base;
    this.cookies = new Map();
  }

  cookieHeader() {
    return [...this.cookies.entries()].map(([key, value]) => `${key}=${value}`).join('; ');
  }

  store(response) {
    const cookies = response.headers.getSetCookie?.() || [];
    for (const cookie of cookies) {
      const [pair] = cookie.split(';');
      const index = pair.indexOf('=');
      const name = pair.slice(0, index).trim();
      const value = pair.slice(index + 1).trim();
      if (value === '' || /expires=Thu, 01 Jan 1970/i.test(cookie)) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
  }

  async request(path, { method = 'GET', body, headers = {} } = {}) {
    const finalHeaders = { accept: 'application/json', ...headers };
    if (body !== undefined) finalHeaders['content-type'] = 'application/json';
    if (method !== 'GET' && method !== 'HEAD') {
      finalHeaders['x-csrf-token'] = this.cookies.get('sl_csrf') || '';
    }
    if (this.cookies.size) finalHeaders.cookie = this.cookieHeader();
    const response = await fetch(`${this.base}${path}`, {
      method,
      headers: finalHeaders,
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: 'manual',
    });
    this.store(response);
    const text = await response.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { /* non-JSON */ }
    return { status: response.status, body: json, text, headers: response.headers };
  }

  get(path) { return this.request(path); }
  post(path, body) { return this.request(path, { method: 'POST', body }); }
  put(path, body) { return this.request(path, { method: 'PUT', body }); }
  patch(path, body) { return this.request(path, { method: 'PATCH', body }); }
  del(path, body) { return this.request(path, { method: 'DELETE', body }); }
}

export function uniqueEmail(prefix = 'user') {
  return `${prefix}-${randomBytes(6).toString('hex')}@example.test`;
}

export async function signup(client, { name = 'Test User', password = 'correct-horse-9', orgName } = {}) {
  const email = uniqueEmail();
  // Prime the CSRF cookie with a page request, like a browser would.
  await client.get('/');
  const response = await client.post('/api/v1/auth/signup', { name, email, password, orgName });
  return { email, password, response };
}
