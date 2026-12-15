(function () {
  const loginView = document.getElementById('admin-login-view');
  const dashboardView = document.getElementById('admin-dashboard-view');
  const loginForm = document.getElementById('admin-login-form');
  const loginErr = document.getElementById('admin-login-err');
  const usernameInput = document.getElementById('admin-username');
  const passwordInput = document.getElementById('admin-password');

  const statsEl = document.getElementById('admin-stats');
  const roomsListEl = document.getElementById('admin-rooms-list');
  const clientsListEl = document.getElementById('admin-clients-list');
  const logsListEl = document.getElementById('admin-logs-list');

  const settingShowAll = document.getElementById('setting-show-all');
  const settingAdminToAll = document.getElementById('setting-admin-to-all');

  const logModal = document.getElementById('log-modal');
  const logModalTitle = document.getElementById('log-modal-title');
  const logModalContent = document.getElementById('log-modal-content');
  const logModalClose = document.getElementById('log-modal-close');

  let pollTimer = null;

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str == null ? '' : String(str);
    return div.innerHTML;
  }

  function formatUptime(sec) {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return `${h}г ${m}хв ${s}с`;
  }

  function formatSize(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function showDashboard() {
    loginView.style.display = 'none';
    dashboardView.style.display = 'block';
    refreshAll();
    if (!pollTimer) {
      pollTimer = setInterval(refreshAll, 5000);
    }
  }

  function showLogin() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    dashboardView.style.display = 'none';
    loginView.style.display = 'block';
    passwordInput.value = '';
    passwordInput.focus();
  }

  async function apiFetch(url, options = {}) {
    const res = await fetch(url, {
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options,
    });
    let data = {};
    try { data = await res.json(); } catch (_) {}
    if (res.status === 401 && url !== '/api/admin/login') {
      showLogin();
      throw new Error('Unauthorized');
    }
    if (!res.ok) {
      throw new Error(data.error || `HTTP ${res.status}`);
    }
    return data;
  }

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    loginErr.style.display = 'none';
    try {
      await apiFetch('/api/admin/login', {
        method: 'POST',
        body: JSON.stringify({
          username: usernameInput.value.trim(),
          password: passwordInput.value,
        }),
      });
      showDashboard();
    } catch (err) {
      loginErr.textContent = err.message || 'Помилка входу.';
      loginErr.style.display = 'block';
    }
  });

  document.getElementById('admin-logout-btn').addEventListener('click', async () => {
    try { await apiFetch('/api/admin/logout', { method: 'POST', body: '{}' }); } catch (_) {}
    showLogin();
  });

  document.getElementById('admin-refresh-btn').addEventListener('click', refreshAll);

  async function updateSettings() {
    try {
      await apiFetch('/api/admin/settings', {
        method: 'POST',
        body: JSON.stringify({
          pref_show_all: settingShowAll.checked,
          pref_admin_to_all: settingAdminToAll.checked,
        }),
      });
    } catch (err) {
      alert(err.message);
    }
  }
  settingShowAll.addEventListener('change', updateSettings);
  settingAdminToAll.addEventListener('change', updateSettings);

  function renderOverview(data) {
    const srv = data.server;
    settingShowAll.checked = !!srv.pref_show_all;
    settingAdminToAll.checked = !!srv.pref_admin_to_all;

    statsEl.innerHTML = `
      <div class="stat-card"><div class="stat-label">Аптайм</div><div class="stat-value">${escapeHtml(formatUptime(srv.uptime))}</div></div>
      <div class="stat-card"><div class="stat-label">Підключення</div><div class="stat-value">${srv.connections}</div></div>
      <div class="stat-card"><div class="stat-label">Активні кімнати</div><div class="stat-value">${srv.rooms_count}</div></div>
      <div class="stat-card"><div class="stat-label">Активні дзвінки</div><div class="stat-value">${srv.calls_count}</div></div>
      <div class="stat-card"><div class="stat-label">LAN IP / Wi-Fi</div><div class="stat-value mono">${escapeHtml(srv.ip)}<br><span class="muted">${escapeHtml(srv.ssid)}</span></div></div>
    `;

    if (!data.rooms.length) {
      roomsListEl.innerHTML = '<div class="muted">Немає активних кімнат.</div>';
    } else {
      roomsListEl.innerHTML = data.rooms.map((r) => `
        <div class="room-card">
          <div class="room-head">
            <div>
              <strong>${escapeHtml(r.room)}</strong>
              ${r.has_password ? '<span class="tag-pill tag-lock">Пароль</span>' : ''}
              ${r.call_count > 0 ? `<span class="tag-pill tag-call">Дзвінок: ${r.call_count}</span>` : ''}
              <div class="room-meta">Створив: ${escapeHtml(r.created_by)} · Повідомлень: ${r.messages_count} · Учасників: ${r.participants.length}</div>
            </div>
            <div class="admin-actions">
              <a class="btn-secondary" href="/?admin_join=${encodeURIComponent(r.room)}">Увійти без пароля</a>
              <button type="button" class="btn-danger" data-del-room="${escapeHtml(r.room)}">Закрити чат</button>
            </div>
          </div>
          <div class="participant-list">
            ${r.participants.length ? r.participants.map((p) => `
              <div class="participant-row">
                <div>
                  <strong>${escapeHtml(p.name)}</strong>
                  ${p.is_admin ? '<span class="admin-badge">ADMIN</span>' : ''}
                  ${p.in_call ? '<span class="tag-pill tag-call">У дзвінку</span>' : ''}
                  <span class="mono muted"> · IP: ${escapeHtml(p.ip)} · sid: ${escapeHtml(p.sid)}</span>
                </div>
                <button type="button" class="btn-danger" data-kick-sid="${escapeHtml(p.sid)}" data-kick-room="${escapeHtml(r.room)}">Кікнути</button>
              </div>
            `).join('') : '<div class="muted">Учасників немає.</div>'}
          </div>
        </div>
      `).join('');
    }

    if (!data.clients.length) {
      clientsListEl.innerHTML = '<div class="muted">Немає активних підключень.</div>';
    } else {
      clientsListEl.innerHTML = `<div class="participant-list">` + data.clients.map((c) => `
        <div class="participant-row">
          <div>
            <span class="mono">${escapeHtml(c.sid)}</span>
            ${c.is_admin ? '<span class="admin-badge">ADMIN</span>' : ''}
            ${c.is_local ? '<span class="tag-pill">local</span>' : ''}
            <span class="muted"> · IP: <span class="mono">${escapeHtml(c.ip)}</span></span>
            <span class="muted"> · Кімнати: ${c.rooms.length ? c.rooms.map((rm) => escapeHtml(`${rm.room} (${rm.name})`)).join(', ') : 'немає'}</span>
          </div>
          ${c.rooms.length ? `<button type="button" class="btn-danger" data-kick-sid="${escapeHtml(c.sid)}" data-kick-room="">Кікнути з усіх</button>` : ''}
        </div>
      `).join('') + `</div>`;
    }
  }

  function renderLogs(data) {
    if (!data.entries.length) {
      logsListEl.innerHTML = '<div class="muted">Логів та файлів поки немає.</div>';
      return;
    }
    logsListEl.innerHTML = data.entries.map((entry) => `
      <div class="room-card">
        <div class="room-head">
          <div>
            <strong>${escapeHtml(entry.dir)}</strong>
            <div class="room-meta">${entry.has_log ? `chat.txt (${formatSize(entry.log_size)})` : 'Без chat.txt'} · Файлів: ${entry.files.length}</div>
          </div>
          <div class="admin-actions">
            ${entry.has_log ? `<button type="button" class="btn-secondary" data-view-log="${escapeHtml(entry.dir)}">Переглянути лог</button>` : ''}
          </div>
        </div>
        ${entry.files.length ? `
          <div class="participant-list">
            ${entry.files.map((f) => `
              <div class="participant-row">
                <span class="mono">${escapeHtml(f.name)} <span class="muted">(${formatSize(f.size)})</span></span>
                <div class="admin-actions">
                  <a class="btn-secondary" href="/api/admin/files/download?dir=${encodeURIComponent(entry.dir)}&file=${encodeURIComponent(f.name)}">Завантажити</a>
                  <button type="button" class="btn-danger" data-del-dir="${escapeHtml(entry.dir)}" data-del-file="${escapeHtml(f.name)}">Видалити</button>
                </div>
              </div>
            `).join('')}
          </div>
        ` : ''}
      </div>
    `).join('');
  }

  async function refreshAll() {
    try {
      const [overview, logs] = await Promise.all([
        apiFetch('/api/admin/overview'),
        apiFetch('/api/admin/logs'),
      ]);
      renderOverview(overview);
      renderLogs(logs);
    } catch (_) {}
  }

  document.addEventListener('click', async (e) => {
    const kickBtn = e.target.closest('[data-kick-sid]');
    if (kickBtn) {
      const sid = kickBtn.getAttribute('data-kick-sid');
      const room = kickBtn.getAttribute('data-kick-room');
      try {
        await apiFetch('/api/admin/kick', {
          method: 'POST',
          body: JSON.stringify({ sid, room }),
        });
        await refreshAll();
      } catch (err) {
        alert(err.message);
      }
      return;
    }

    const delRoomBtn = e.target.closest('[data-del-room]');
    if (delRoomBtn) {
      const room = delRoomBtn.getAttribute('data-del-room');
      if (!confirm(`Закрити та видалити чат "${room}"?`)) return;
      try {
        await apiFetch('/api/admin/delete_room', {
          method: 'POST',
          body: JSON.stringify({ room }),
        });
        await refreshAll();
      } catch (err) {
        alert(err.message);
      }
      return;
    }

    const viewLogBtn = e.target.closest('[data-view-log]');
    if (viewLogBtn) {
      const dir = viewLogBtn.getAttribute('data-view-log');
      try {
        const res = await apiFetch(`/api/admin/logs/view?dir=${encodeURIComponent(dir)}`);
        logModalTitle.textContent = `Лог: ${dir} (рядків: ${res.total_lines})`;
        logModalContent.textContent = res.content || '(порожньо)';
        logModal.style.display = 'flex';
      } catch (err) {
        alert(err.message);
      }
      return;
    }

    const delFileBtn = e.target.closest('[data-del-dir]');
    if (delFileBtn) {
      const dir = delFileBtn.getAttribute('data-del-dir');
      const file = delFileBtn.getAttribute('data-del-file');
      if (!confirm(`Видалити файл "${dir}/${file}"?`)) return;
      try {
        await apiFetch('/api/admin/files/delete', {
          method: 'POST',
          body: JSON.stringify({ dir, file }),
        });
        await refreshAll();
      } catch (err) {
        alert(err.message);
      }
    }
  });

  logModalClose.addEventListener('click', () => { logModal.style.display = 'none'; });
  logModal.addEventListener('click', (e) => { if (e.target === logModal) logModal.style.display = 'none'; });

  if (dashboardView.style.display !== 'none') {
    showDashboard();
  }
})();
