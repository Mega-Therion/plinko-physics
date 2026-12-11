// SaaS toolbar for the lab page. Keeps the lab untouched except for this one
// script: it shows the open workspace, saves the board snapshot, and restores
// a saved workspace by replaying its drops through the lab's public API.
(() => {
  const params = new URLSearchParams(location.search);
  const workspaceId = params.get('workspace');
  const lab = () => window.spectralPlinko;

  function csrf() {
    const match = document.cookie.match(/(?:^|; )sl_csrf=([^;]*)/);
    return match ? decodeURIComponent(match[1]) : '';
  }

  async function api(path, options = {}) {
    const headers = { accept: 'application/json' };
    if (options.body !== undefined) headers['content-type'] = 'application/json';
    if (options.method && options.method !== 'GET') headers['x-csrf-token'] = csrf();
    const response = await fetch(path, {
      ...options,
      headers,
      credentials: 'same-origin',
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
    if (response.status === 401) { location.replace(`/login?next=${encodeURIComponent(location.pathname + location.search)}`); throw new Error('Sign in required.'); }
    if (response.status === 204) return null;
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload?.error?.message || 'Request failed.');
    return payload;
  }

  const bar = document.createElement('div');
  bar.className = 'control';
  bar.style.cssText = 'display:flex;align-items:center;gap:8px;padding:4px 6px 4px 10px;border-color:rgba(103,232,249,.25)';
  bar.innerHTML = `
    <a href="/dashboard" style="color:#94a3b8;font-size:10px;letter-spacing:.05em">← WORKSPACES</a>
    <span id="labWorkspaceName" style="color:#e9eff8;font-size:11px;max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">…</span>
    <button id="labSave" type="button" class="control" style="padding:5px 9px;font-size:10px">SAVE</button>
    <span id="labSaveState" style="color:#64748b;font-size:9px;letter-spacing:.05em"></span>`;

  const controls = document.querySelector('.topline .controls');
  if (controls) controls.prepend(bar);

  let workspace = null;
  let saving = false;

  function setState(text, tone = '#64748b') {
    const node = document.getElementById('labSaveState');
    if (node) { node.textContent = text; node.style.color = tone; }
  }

  function snapshot() {
    const state = lab()?.getState?.() || {};
    const view = lab()?.getView?.() || {};
    return {
      schema: 'spectral-workspace/v1',
      savedAt: new Date().toISOString(),
      gravityPercent: state.gravityPercent,
      paused: state.paused,
      experiment: state.experiment,
      theoryBridge: state.theoryBridge,
      camera: view.camera,
      ringTurn: view.ringTurn,
      disks: (state.disks || []).map((disk) => ({
        name: disk.name,
        kind: disk.kind,
        spectrum: disk.spectrum,
        maxTier: disk.maxTier,
        domain: disk.domain,
        settleRow: disk.settleRow,
      })),
    };
  }

  async function save() {
    if (!workspace || saving) return;
    saving = true;
    setState('saving…', '#fbbf24');
    try {
      const { workspace: updated } = await api(`/api/v1/workspaces/${workspace.id}`, {
        method: 'PUT',
        body: { data: snapshot(), expectedVersion: workspace.version },
      });
      workspace = updated;
      setState(`saved v${updated.version} · ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`, '#6ee7b7');
    } catch (error) {
      setState(error.message.includes('changed') ? 'changed elsewhere — reload' : 'save failed', '#fb7185');
    } finally {
      saving = false;
    }
  }

  function apply(saved) {
    const state = saved?.data || {};
    const api = lab();
    if (!api) return;
    if (Array.isArray(state.disks) && state.disks.length) {
      api.command?.('clear');
      if (Number.isFinite(state.gravityPercent)) api.setGravity?.(state.gravityPercent);
      state.disks.forEach((disk, index) => {
        setTimeout(() => {
          api.drop?.({
            name: disk.name,
            kind: disk.kind,
            spectrum: disk.spectrum,
            maxTier: disk.maxTier,
            domain: disk.domain,
          });
        }, index * 140);
      });
    }
    setState(`loaded v${saved.version}`, '#6ee7b7');
  }

  async function boot() {
    if (!workspaceId) {
      document.getElementById('labWorkspaceName').textContent = 'unsaved board';
      setState('no workspace');
      document.getElementById('labSave').disabled = true;
      return;
    }
    try {
      const { workspace: loaded } = await api(`/api/v1/workspaces/${workspaceId}`);
      workspace = loaded;
      document.getElementById('labWorkspaceName').textContent = loaded.name;
      document.title = `${loaded.name} · Spectral Lab`;
      apply(loaded);
      document.getElementById('labSave').addEventListener('click', save);
      // Autosave while the board is in use.
      setInterval(() => {
        if (!saving && document.visibilityState === 'visible') save();
      }, 60_000);
    } catch (error) {
      document.getElementById('labWorkspaceName').textContent = 'workspace unavailable';
      setState(error.message, '#fb7185');
    }
  }

  // The lab boots asynchronously; wait for its public API before loading.
  let attempts = 0;
  const timer = setInterval(() => {
    attempts += 1;
    if (lab()) { clearInterval(timer); boot(); }
    else if (attempts > 100) { clearInterval(timer); setState('lab failed to start', '#fb7185'); }
  }, 100);
})();
