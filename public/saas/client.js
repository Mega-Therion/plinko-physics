const CSRF_COOKIE = 'sl_csrf';

export class ApiError extends Error {
  constructor(status, payload) {
    super(payload?.error?.message || `Request failed (${status})`);
    this.status = status;
    this.code = payload?.error?.code || 'request_failed';
    this.details = payload?.error?.details;
    this.requestId = payload?.error?.requestId;
  }
}

function csrfToken() {
  const match = document.cookie.match(new RegExp(`(?:^|; )${CSRF_COOKIE}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : '';
}

export async function api(path, { method = 'GET', body, redirectOn401 = false } = {}) {
  const headers = { accept: 'application/json' };
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (method !== 'GET' && method !== 'HEAD') headers['x-csrf-token'] = csrfToken();
  const orgId = getOrgId();
  if (orgId) headers['x-org-id'] = orgId;
  const response = await fetch(path, {
    method,
    headers,
    credentials: 'same-origin',
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (response.status === 401 && redirectOn401) {
    const next = encodeURIComponent(location.pathname + location.search);
    location.replace(`/login?next=${next}`);
    throw new ApiError(401, { error: { message: 'Sign in required.' } });
  }
  if (response.status === 204) return null;
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    // A stale organization selection should not wedge the whole app.
    if (response.status === 403 && orgId && /not a member of that organization/i.test(payload?.error?.message || '')) {
      setOrgId(null);
      return api(path, { method, body, redirectOn401 });
    }
    throw new ApiError(response.status, payload);
  }
  return payload;
}

export function getOrgId() {
  try { return localStorage.getItem('sl_org') || ''; } catch { return ''; }
}

export function setOrgId(id) {
  try {
    if (id) localStorage.setItem('sl_org', id);
    else localStorage.removeItem('sl_org');
  } catch { /* storage unavailable */ }
}

// Render a workspace switcher when the account belongs to several organizations.
export function mountOrgSwitcher(me) {
  if (!me.orgs || me.orgs.length < 2) return;
  if (!me.orgs.some((org) => org.id === getOrgId())) setOrgId(me.org.id);
  const host = document.querySelector('.side-foot');
  if (!host || host.querySelector('#orgSwitcher')) return;
  const select = document.createElement('select');
  select.id = 'orgSwitcher';
  select.className = 'input';
  select.style.cssText = 'padding:6px 8px;font-size:12px';
  select.setAttribute('aria-label', 'Switch organization');
  select.innerHTML = me.orgs.map((org) => `<option value="${org.id}" ${org.id === me.org.id ? 'selected' : ''}>${org.name}</option>`).join('');
  select.addEventListener('change', () => { setOrgId(select.value); location.reload(); });
  host.prepend(select);
}

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
}

export function money(cents) {
  if (!cents) return 'Free';
  return `$${(cents / 100).toFixed(0)}`;
}

export function relativeTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  const diff = (Date.now() - date.getTime()) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 604800) return `${Math.floor(diff / 86400)}d ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

let toastTimer;
export function toast(message, kind = 'ok') {
  let node = document.querySelector('.toast');
  if (!node) {
    node = document.createElement('div');
    node.className = 'toast';
    node.setAttribute('role', 'status');
    document.body.appendChild(node);
  }
  node.textContent = message;
  node.className = `toast show ${kind === 'err' ? 'err' : 'ok'}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { node.className = 'toast'; }, 4200);
}

export function showAlert(id, message, kind = 'error') {
  const node = document.getElementById(id);
  if (!node) return;
  node.textContent = message;
  node.className = `alert show ${kind}`;
}

export function hideAlert(id) {
  const node = document.getElementById(id);
  if (node) node.className = 'alert';
}

export async function loadSession() {
  return api('/api/v1/auth/me', { redirectOn401: true });
}

export function setBusy(button, busy, label) {
  if (!button) return;
  if (busy) {
    button.dataset.label = button.textContent;
    button.disabled = true;
    button.textContent = label || 'Working…';
  } else {
    button.disabled = false;
    if (button.dataset.label) button.textContent = button.dataset.label;
  }
}

export function initials(name) {
  return String(name || '?').split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase();
}

export function planLabel(plan) {
  return { free: 'Free', pro: 'Pro', team: 'Team' }[plan] || plan;
}
