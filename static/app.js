(function () {
  // Mobile browsers don't shrink `100vh` when the on-screen keyboard opens,
  // and some don't handle rotation cleanly either. Track the real usable
  // height ourselves and expose it as a CSS variable everything else uses.
  function updateAppHeight() {
    const h = (window.visualViewport ? window.visualViewport.height : window.innerHeight);
    document.documentElement.style.setProperty('--app-height', h + 'px');
  }
  updateAppHeight();
  window.addEventListener('resize', updateAppHeight);
  window.addEventListener('orientationchange', updateAppHeight);
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', updateAppHeight);
  }
})();

(function () {
  const appEl = document.getElementById('app');
  const isLocalAdmin = appEl && appEl.dataset.localAdmin === '1';
  let isAdmin = !!(appEl && appEl.dataset.isAdmin === '1');
  const adminUser = (appEl && appEl.dataset.adminUser) || 'admin';

  const socket = io();

  /** @type {Object<string, {name: string, messages: any[], unread: number}>} */
  const chats = {};
  let activeRoom = null;

  const tabList = document.getElementById('tab-list');
  const emptyState = document.getElementById('empty-state');
  const chatView = document.getElementById('chat-view');
  const chatRoomName = document.getElementById('chat-room-name');
  const messagesEl = document.getElementById('messages');
  const messageForm = document.getElementById('message-form');
  const messageInput = document.getElementById('message-input');
  const leaveBtn = document.getElementById('leave-btn');
  const attachBtn = document.getElementById('attach-btn');
  const fileInput = document.getElementById('file-input');
  const uploadProgress = document.getElementById('upload-progress');
  const sidebarEl = document.getElementById('sidebar');
  const collapseSidebarBtn = document.getElementById('collapse-sidebar-btn');
  const expandSidebarBtn = document.getElementById('expand-sidebar-btn');

  const STORAGE_KEY = 'hosttalk_last_name';
  const SIDEBAR_COLLAPSED_KEY = 'hosttalk_sidebar_collapsed';

  // ============================================================
  // Collapsible sidebar (chat list)
  // ============================================================
  function setSidebarCollapsed(collapsed) {
    sidebarEl.style.display = collapsed ? 'none' : 'flex';
    expandSidebarBtn.style.display = collapsed ? 'inline-block' : 'none';
    document.body.classList.toggle('sidebar-collapsed', collapsed);
    localStorage.setItem(SIDEBAR_COLLAPSED_KEY, collapsed ? '1' : '0');
  }

  collapseSidebarBtn.addEventListener('click', () => setSidebarCollapsed(true));
  expandSidebarBtn.addEventListener('click', () => setSidebarCollapsed(false));
  setSidebarCollapsed(localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1');


  // ============================================================
  // Create / Join modals
  // ============================================================
  const createModal = document.getElementById('create-modal');
  const createForm = document.getElementById('create-form');
  const createRoomInput = document.getElementById('create-room');
  const createNameInput = document.getElementById('create-name');
  const createHasPassword = document.getElementById('create-has-password');
  const createPasswordRow = document.getElementById('create-password-row');
  const createPasswordInput = document.getElementById('create-password');

  const joinModal = document.getElementById('join-modal');
  const joinForm = document.getElementById('join-form');
  const joinRoomInput = document.getElementById('join-room');
  const joinNameInput = document.getElementById('join-name');
  const joinPasswordInput = document.getElementById('join-password');

  function openCreateModal() {
    createRoomInput.value = '';
    createNameInput.value = localStorage.getItem(STORAGE_KEY) || (isAdmin ? 'Admin' : '');
    createHasPassword.checked = false;
    createPasswordInput.value = '';
    createPasswordRow.style.display = 'none';
    createModal.style.display = 'flex';
    createRoomInput.focus();
  }
  function closeCreateModal() { createModal.style.display = 'none'; }

  function openJoinModal() {
    joinRoomInput.value = '';
    joinNameInput.value = localStorage.getItem(STORAGE_KEY) || (isAdmin ? 'Admin' : '');
    joinPasswordInput.value = '';
    joinPasswordInput.placeholder = isAdmin
      ? 'Залиш пустим для входу як Admin без пароля'
      : 'Залиш пустим, якщо без пароля';
    joinModal.style.display = 'flex';
    joinRoomInput.focus();
  }
  function closeJoinModal() { joinModal.style.display = 'none'; }

  document.getElementById('create-chat-btn').addEventListener('click', openCreateModal);
  document.getElementById('empty-create-btn').addEventListener('click', openCreateModal);
  document.getElementById('create-cancel').addEventListener('click', closeCreateModal);
  createModal.addEventListener('click', (e) => { if (e.target === createModal) closeCreateModal(); });

  document.getElementById('join-chat-btn').addEventListener('click', openJoinModal);
  document.getElementById('empty-join-btn').addEventListener('click', openJoinModal);
  document.getElementById('join-cancel').addEventListener('click', closeJoinModal);
  joinModal.addEventListener('click', (e) => { if (e.target === joinModal) closeJoinModal(); });

  createHasPassword.addEventListener('change', () => {
    createPasswordRow.style.display = createHasPassword.checked ? 'flex' : 'none';
  });

  createForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const room = createRoomInput.value.trim();
    const name = createNameInput.value.trim();
    const hasPassword = createHasPassword.checked;
    const password = createPasswordInput.value.trim();
    if (!room || !name) return;
    if (hasPassword && !password) { alert('Введи пароль або вимкни повзунок.'); return; }

    localStorage.setItem(STORAGE_KEY, name);
    chats[room] = { name, messages: [], unread: 0, password: hasPassword ? password : '', joined: true };
    socket.emit('create_room', { room, name, has_password: hasPassword, password });
    closeCreateModal();
  });

  joinForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const room = joinRoomInput.value.trim();
    const name = joinNameInput.value.trim();
    const password = joinPasswordInput.value.trim();
    if (!room || !name) return;

    localStorage.setItem(STORAGE_KEY, name);

    if (chats[room] && chats[room].joined) {
      if (name !== chats[room].name) {
        alert(`Ти вже в чаті "${room}" під ім'ям "${chats[room].name}".`);
      }
      switchTab(room);
      closeJoinModal();
      return;
    }

    chats[room] = { name, messages: [], unread: 0, password, joined: true };
    socket.emit('join_room', { room, name, password, admin_bypass: isAdmin && !password });
    closeJoinModal();
  });

  // ============================================================
  // Local-only Admin modal (only present on https://127.0.0.1:6767)
  // ============================================================
  const adminBtn = document.getElementById('admin-btn');
  const emptyAdminBtn = document.getElementById('empty-admin-btn');
  const chatAdminPill = document.getElementById('chat-admin-pill');
  const adminModal = document.getElementById('admin-modal');
  const adminModalForm = document.getElementById('admin-modal-form');
  const adminModalAuthed = document.getElementById('admin-modal-authed');
  const adminModalUser = document.getElementById('admin-modal-user');
  const adminModalPass = document.getElementById('admin-modal-pass');
  const adminModalErr = document.getElementById('admin-modal-err');

  function syncAdminUI() {
    if (!isLocalAdmin) return;
    if (adminBtn) adminBtn.classList.toggle('is-admin-active', isAdmin);
    if (emptyAdminBtn) emptyAdminBtn.textContent = isAdmin ? 'Адмін-панель' : 'Вхід Admin';
    if (chatAdminPill) chatAdminPill.style.display = isAdmin ? 'inline-block' : 'none';
    if (adminModalForm) adminModalForm.style.display = isAdmin ? 'none' : 'block';
    if (adminModalAuthed) adminModalAuthed.style.display = isAdmin ? 'block' : 'none';
  }

  function openAdminModal() {
    if (!adminModal) return;
    syncAdminUI();
    if (adminModalErr) adminModalErr.style.display = 'none';
    if (adminModalUser && !adminModalUser.value) adminModalUser.value = adminUser;
    if (adminModalPass) adminModalPass.value = '';
    adminModal.style.display = 'flex';
    if (!isAdmin && adminModalPass) adminModalPass.focus();
  }
  function closeAdminModal() {
    if (adminModal) adminModal.style.display = 'none';
  }

  if (isLocalAdmin && adminModal) {
    if (adminBtn) adminBtn.addEventListener('click', openAdminModal);
    if (emptyAdminBtn) {
      emptyAdminBtn.addEventListener('click', () => {
        if (isAdmin) {
          window.location.href = '/admin';
        } else {
          openAdminModal();
        }
      });
    }
    const adminCancelBtn = document.getElementById('admin-cancel');
    const adminAuthedCloseBtn = document.getElementById('admin-authed-close');
    const adminLogoutBtn = document.getElementById('admin-modal-logout');
    if (adminCancelBtn) adminCancelBtn.addEventListener('click', closeAdminModal);
    if (adminAuthedCloseBtn) adminAuthedCloseBtn.addEventListener('click', closeAdminModal);
    adminModal.addEventListener('click', (e) => { if (e.target === adminModal) closeAdminModal(); });

    if (adminModalForm) {
      adminModalForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        adminModalErr.style.display = 'none';
        try {
          const res = await fetch('/api/admin/login', {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              username: adminModalUser.value.trim(),
              password: adminModalPass.value,
            }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            adminModalErr.textContent = data.error || 'Невірний логін або пароль.';
            adminModalErr.style.display = 'block';
            return;
          }
          isAdmin = true;
          localStorage.setItem(STORAGE_KEY, 'Admin');
          syncAdminUI();
          closeAdminModal();
          // Reconnect Socket.IO so the server reads the new authenticated session cookie
          socket.disconnect();
          socket.connect();
        } catch (err) {
          adminModalErr.textContent = 'Помилка з\'єднання.';
          adminModalErr.style.display = 'block';
        }
      });
    }

    if (adminLogoutBtn) {
      adminLogoutBtn.addEventListener('click', async () => {
        try {
          await fetch('/api/admin/logout', { method: 'POST', credentials: 'same-origin' });
        } catch (_) {}
        isAdmin = false;
        Object.keys(chats).forEach((r) => {
          if (!chats[r].joined) delete chats[r];
        });
        if (activeRoom && !chats[activeRoom]) {
          activeRoom = Object.keys(chats)[0] || null;
        }
        renderTabs();
        if (activeRoom) switchTab(activeRoom);
        syncAdminUI();
        closeAdminModal();
        socket.disconnect();
        socket.connect();
      });
    }
    syncAdminUI();
  }

  socket.on('create_error', (data) => {
    if (data.room) delete chats[data.room];
    alert(data.error || "Не вдалось створити чат.");
    if (activeRoom === data.room) activeRoom = Object.keys(chats)[0] || null;
    renderTabs();
    if (activeRoom) switchTab(activeRoom);
  });

  // ============================================================
  // Tabs
  // ============================================================
  function renderTabs() {
    tabList.innerHTML = '';
    const roomNames = Object.keys(chats);

    if (roomNames.length === 0) {
      emptyState.style.display = 'flex';
      chatView.style.display = 'none';
      return;
    }

    roomNames.forEach((room) => {
      const chat = chats[room];
      const tab = document.createElement('div');
      tab.className = 'tab' + (room === activeRoom ? ' active' : '');
      const statusIcon = (!chat.joined && isAdmin) ? '<span class="tab-status" title="Спостереження (не в чаті)">👁</span>' : '';
      tab.innerHTML = `
        <span class="tab-name">${escapeHtml(room)}</span>
        ${statusIcon}
        ${chat.unread > 0 ? `<span class="badge">${chat.unread}</span>` : ''}
      `;
      tab.addEventListener('click', () => switchTab(room));
      tabList.appendChild(tab);
    });
  }

  function switchTab(room) {
    if (!chats[room]) return;
    activeRoom = room;
    chats[room].unread = 0;
    emptyState.style.display = 'none';
    chatView.style.display = 'flex';
    const isJoined = !!chats[room].joined;
    chatRoomName.textContent = isJoined
      ? `${room}  ·  ${chats[room].name}`
      : `${room}  ·  перегляд (Admin)`;
    leaveBtn.style.display = isJoined ? 'inline-block' : 'none';
    if (!isJoined && isAdmin) {
      socket.emit('admin_peek_room', { room });
    }
    renderTabs();
    renderMessages();
    updateCallUI();
    chatView.classList.remove('room-switching');
    void chatView.offsetWidth;
    chatView.classList.add('room-switching');
    messageInput.focus();
  }

  leaveBtn.addEventListener('click', () => {
    if (!activeRoom) return;
    const room = activeRoom;
    if (!chats[room] || !chats[room].joined) return;
    if (callState.room === room) hangUp();
    socket.emit('leave_room', { room });
    if (isAdmin) {
      chats[room].joined = false;
      chats[room].name = 'Admin';
      switchTab(room);
      return;
    }
    delete chats[room];
    const remaining = Object.keys(chats);
    activeRoom = remaining.length ? remaining[0] : null;
    if (activeRoom) {
      switchTab(activeRoom);
    } else {
      renderTabs();
    }
  });

  // ============================================================
  // Messages
  // ============================================================
  function renderMessages() {
    if (!activeRoom) return;
    const chat = chats[activeRoom];
    messagesEl.innerHTML = '';
    chat.messages.forEach((m) => messagesEl.appendChild(renderMessage(m, chat.name)));
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function appendMessage(m, myName) {
    const el = renderMessage(m, myName);
    el.classList.add('msg-new');
    messagesEl.appendChild(el);
    while (messagesEl.children.length > 50) {
      messagesEl.removeChild(messagesEl.firstElementChild);
    }
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function renderMessage(m, myName) {
    const el = document.createElement('div');
    if (m.system) {
      el.className = 'msg system';
      el.textContent = m.msg;
      return el;
    }
    const mine = m.name === myName;
    el.className = 'msg' + (mine ? ' mine' : '');
    const badge = m.is_admin ? '<span class="admin-badge">ADMIN</span>' : '';
    let author = '';
    if (!mine) {
      author = `<div class="msg-author">${escapeHtml(m.name)}${badge}</div>`;
    } else if (m.is_admin) {
      author = `<div class="msg-author">${escapeHtml(m.name)}${badge}</div>`;
    }
    const bubble = m.file ? renderFileBubbleHtml(m.file) : `<div class="msg-bubble">${escapeHtml(m.msg)}</div>`;
    el.innerHTML = author + bubble;
    return el;
  }

  function formatSize(bytes) {
    if (!bytes && bytes !== 0) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function renderFileBubbleHtml(file) {
    const url = escapeHtml(file.url);
    const name = escapeHtml(file.filename);
    const size = formatSize(file.size);

    if (file.kind === 'image') {
      return `<button type="button" class="msg-file-image" data-lightbox-src="${url}" data-lightbox-alt="${name}"><img src="${url}" alt="${name}"></button>`;
    }
    if (file.kind === 'video') {
      return `<video class="msg-file-video" src="${url}" controls></video>`;
    }
    return `
      <a href="${url}" download="${name}" class="msg-bubble msg-file-generic">
        <span class="file-icon">📄</span>
        <span class="file-info"><span class="file-name">${name}</span><span class="file-size">${size}</span></span>
      </a>
    `;
  }

  const imageLightbox = document.getElementById('image-lightbox');
  const imageLightboxImg = document.getElementById('image-lightbox-img');
  const imageLightboxClose = document.getElementById('image-lightbox-close');

  function closeLightbox() {
    if (!imageLightbox) return;
    imageLightbox.style.display = 'none';
    if (imageLightboxImg) imageLightboxImg.src = '';
  }

  if (imageLightbox) {
    messagesEl.addEventListener('click', (e) => {
      const btn = e.target.closest('.msg-file-image[data-lightbox-src]');
      if (!btn) return;
      imageLightboxImg.src = btn.getAttribute('data-lightbox-src') || '';
      imageLightboxImg.alt = btn.getAttribute('data-lightbox-alt') || '';
      imageLightbox.style.display = 'flex';
    });
    if (imageLightboxClose) imageLightboxClose.addEventListener('click', closeLightbox);
    imageLightbox.addEventListener('click', (e) => { if (e.target === imageLightbox) closeLightbox(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeLightbox(); });
  }

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str == null ? '' : String(str);
    return div.innerHTML;
  }

  messageForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = messageInput.value.trim();
    if (!text || !activeRoom) return;
    const chat = chats[activeRoom];
    socket.emit('message', { room: activeRoom, msg: text, name: (chat && chat.name) || 'Admin' });
    messageInput.value = '';
  });

  attachBtn.addEventListener('click', () => {
    if (!activeRoom) return;
    fileInput.click();
  });

  const MAX_FILE_SIZE = Math.floor(1.35 * 1024 * 1024 * 1024);
  let activeUploads = 0;

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files[0];
    fileInput.value = '';
    if (!file || !activeRoom) return;

    if (file.size > MAX_FILE_SIZE) {
      alert('Файл занадто великий (макс. 1.35 ГБ).');
      return;
    }

    const room = activeRoom;
    const name = chats[room].name;

    const formData = new FormData();
    formData.append('file', file);
    formData.append('room', room);
    formData.append('name', name);
    formData.append('sid', socket.id || '');

    activeUploads += 1;
    uploadProgress.style.display = 'block';
    uploadProgress.textContent = `Завантаження: ${file.name}...`;

    try {
      const res = await fetch('/upload', { method: 'POST', body: formData });
      let data = {};
      try {
        data = await res.json();
      } catch (_) {}

      if (!res.ok) {
        if (res.status === 413) {
          alert(data.error || 'Файл занадто великий (макс. 1.35 ГБ).');
        } else {
          alert(data.error || 'Не вдалось завантажити файл.');
        }
        return;
      }
      if (!chats[room]) return;
      socket.emit('file_message', {
        room, url: data.url, filename: data.filename, kind: data.kind, size: data.size, name,
      });
    } catch (err) {
      alert('Помилка завантаження файлу.');
    } finally {
      activeUploads = Math.max(0, activeUploads - 1);
      if (activeUploads === 0) {
        uploadProgress.style.display = 'none';
      }
    }
  });

  // ============================================================
  // Socket events: chat / rooms
  // ============================================================
  let pendingCallRejoinRoom = null;

  socket.on('history', (data) => {
    const chat = chats[data.room];
    if (!chat) return;
    chat.messages = data.messages || [];
    if (activeRoom === null && chat.joined) {
      switchTab(data.room);
    } else {
      renderTabs();
      if (activeRoom === data.room) renderMessages();
    }
  });

  socket.on('joined', (data) => {
    if (chats[data.room]) {
      chats[data.room].joined = true;
      if (data.name) chats[data.room].name = data.name;
    }
    if (activeRoom === null) switchTab(data.room);
    if (activeRoom === data.room) {
      chatRoomName.textContent = `${data.room}  ·  ${chats[data.room].name}`;
      leaveBtn.style.display = 'inline-block';
    }
    renderTabs();
    if (pendingCallRejoinRoom === data.room && callState.room === data.room) {
      pendingCallRejoinRoom = null;
      socket.emit('call_join', { room: data.room });
    }
  });

  socket.on('admin_rooms_list', (data) => {
    if (!isAdmin) return;
    const incoming = (data && Array.isArray(data.rooms)) ? data.rooms : [];
    const incomingSet = new Set(incoming.map((r) => r.room));

    // Remove unjoined rooms that no longer exist
    Object.keys(chats).forEach((room) => {
      if (!chats[room].joined && !incomingSet.has(room)) {
        delete chats[room];
        if (activeRoom === room) activeRoom = null;
      }
    });

    // Ensure every active room is listed for the admin
    incoming.forEach((r) => {
      if (!chats[r.room]) {
        chats[r.room] = {
          name: 'Admin',
          messages: [],
          unread: 0,
          password: '',
          joined: false,
          has_password: !!r.has_password,
        };
      } else {
        chats[r.room].has_password = !!r.has_password;
      }
    });

    // If URL asked for ?admin_join=<room>, open it silently right away
    const params = new URLSearchParams(window.location.search);
    const adminJoinRoom = (params.get('admin_join') || '').trim();
    if (adminJoinRoom && chats[adminJoinRoom]) {
      params.delete('admin_join');
      const cleanQuery = params.toString();
      history.replaceState(null, '', window.location.pathname + (cleanQuery ? '?' + cleanQuery : ''));
      switchTab(adminJoinRoom);
      return;
    }

    renderTabs();
    if (activeRoom && chats[activeRoom]) {
      renderMessages();
    }
  });

  socket.on('message', (data) => {
    const chat = chats[data.room];
    if (!chat) return;
    chat.messages.push(data);
    if (chat.messages.length > 50) chat.messages.shift();

    if (activeRoom === data.room) {
      appendMessage(data, chat.name);
    } else {
      chat.unread += 1;
      renderTabs();
    }
  });

  socket.on('join_error', (data) => {
    if (data.room && callState.room === data.room) {
      pendingCallRejoinRoom = null;
      hangUp();
    }
    if (data.room) delete chats[data.room];
    alert(data.error || 'Не вдалось приєднатись до чату.');
    if (activeRoom === data.room) activeRoom = Object.keys(chats)[0] || null;
    renderTabs();
    if (activeRoom) switchTab(activeRoom);
  });

  function removeRoomLocally(room, notice) {
    if (!room) return;
    if (callState.room === room) {
      pendingCallRejoinRoom = null;
      hangUp();
    }
    delete chats[room];
    if (activeRoom === room) {
      const remaining = Object.keys(chats);
      activeRoom = remaining.length ? remaining[0] : null;
    }
    renderTabs();
    if (activeRoom) switchTab(activeRoom);
    if (notice) alert(notice);
  }

  socket.on('kicked', (data) => {
    removeRoomLocally(data && data.room, (data && data.reason) || 'Вас виключено з чату.');
  });

  socket.on('room_closed', (data) => {
    removeRoomLocally(data && data.room, (data && data.reason) || 'Чат закрито адміністратором.');
  });

  let sessionRefreshAttempted = false;
  socket.on('refresh_session', async () => {
    if (sessionRefreshAttempted) return;
    sessionRefreshAttempted = true;
    try {
      await fetch('/api/session', { method: 'POST', credentials: 'same-origin' });
      socket.disconnect();
      socket.connect();
    } catch (_) {}
  });

  socket.on('admin_error', (data) => {
    alert((data && data.error) || 'Недостатньо прав.');
  });

  socket.on('connect', () => {
    // Re-join any rooms we had open, in case of reconnect (with cached password, if any)
    if (callState.room) {
      pendingCallRejoinRoom = callState.room;
      resetCallPeers();
    }
    Object.keys(chats).forEach((room) => {
      if (!chats[room].joined) return;
      socket.emit('join_room', {
        room,
        name: chats[room].name,
        password: chats[room].password || '',
        admin_bypass: isAdmin && !chats[room].password,
      });
    });
  });

  // ============================================================
  // Voice / video calls (WebRTC mesh, signaled through Socket.IO)
  // ============================================================
  const callBtn = document.getElementById('call-btn');
  const callBar = document.getElementById('call-bar');
  const callParticipantsEl = document.getElementById('call-participants');
  const callVideosEl = document.getElementById('call-videos');
  const muteBtn = document.getElementById('mute-btn');
  const muteBtnIcon = document.getElementById('mute-btn-icon');
  const cameraBtn = document.getElementById('camera-btn');
  const cameraBtnIcon = document.getElementById('camera-btn-icon');
  const switchCameraBtn = document.getElementById('switch-camera-btn');
  const screenshareBtn = document.getElementById('screenshare-btn');
  const hangupBtn = document.getElementById('hangup-btn');
  let cameraFacingMode = 'user'; // front camera by default
  let isScreenSharing = false;

  const MIC_ON_ICON = "/static/icons/mic_on.png";
  const MIC_OFF_ICON = "/static/icons/mic_off.png";
  const CAMERA_ON_ICON = "/static/icons/camera_on.png";
  const CAMERA_OFF_ICON = "/static/icons/camera_off.png";

  // Fullscreen call view (Telegram-style)
  const fullscreenCallBtn = document.getElementById('fullscreen-call-btn');
  const fullscreenCallEl = document.getElementById('fullscreen-call');
  const fullscreenCallTitle = document.getElementById('fullscreen-call-title');
  const fullscreenCallVideos = document.getElementById('fullscreen-call-videos');
  const exitFullscreenCallBtn = document.getElementById('exit-fullscreen-call-btn');
  const fsMuteBtn = document.getElementById('fs-mute-btn');
  const fsMuteBtnIcon = document.getElementById('fs-mute-btn-icon');
  const fsCameraBtn = document.getElementById('fs-camera-btn');
  const fsCameraBtnIcon = document.getElementById('fs-camera-btn-icon');
  const fsSwitchCameraBtn = document.getElementById('fs-switch-camera-btn');
  const fsScreenshareBtn = document.getElementById('fs-screenshare-btn');
  const fsHangupBtn = document.getElementById('fs-hangup-btn');
  let isFullscreenCall = false;

  function syncCallButtons() {
    fsMuteBtnIcon.src = muteBtnIcon.src;
    fsCameraBtnIcon.src = cameraBtnIcon.src;
    fsScreenshareBtn.classList.toggle('active', screenshareBtn.classList.contains('active'));
  }

  function enterFullscreenCall() {
    if (!callState.room) return;
    fullscreenCallTitle.textContent = callState.room;
    // Reparent the live video/audio elements — moving DOM nodes keeps their
    // srcObject and playback running, so nothing needs to reconnect.
    while (callVideosEl.firstChild) {
      fullscreenCallVideos.appendChild(callVideosEl.firstChild);
    }
    syncCallButtons();
    fullscreenCallEl.style.display = 'flex';
    isFullscreenCall = true;
  }

  function exitFullscreenCall() {
    if (!isFullscreenCall) return;
    while (fullscreenCallVideos.firstChild) {
      callVideosEl.appendChild(fullscreenCallVideos.firstChild);
    }
    fullscreenCallEl.style.display = 'none';
    isFullscreenCall = false;
  }

  // New video/audio elements (camera turned on, a new peer's stream arriving)
  // must land in whichever container is actually visible right now — otherwise
  // they render into the hidden compact bar while fullscreen is open, and look
  // like "camera doesn't turn on" even though the stream is running fine.
  // Some mobile browsers defer repainting an element whose `display` was
  // toggled deep inside an async function (after several awaits) until some
  // unrelated click forces a style recalculation. Reading offsetHeight right
  // after the change forces an immediate, synchronous reflow so the button
  // actually shows up without needing an extra tap somewhere else.
  // Some mobile browsers defer repainting an element whose `display` was
  // toggled deep inside an async function (after several awaits) until some
  // unrelated click forces a style recalculation. We avoid that entirely by
  // toggling the .btn-hidden class (opacity-based) instead of display.
  function setSwitchCameraVisible(visible) {
    switchCameraBtn.classList.toggle('btn-hidden', !visible);
    fsSwitchCameraBtn.classList.toggle('btn-hidden', !visible);
  }

  function getActiveVideosContainer() {
    return isFullscreenCall ? fullscreenCallVideos : callVideosEl;
  }

  fullscreenCallBtn.addEventListener('click', enterFullscreenCall);
  exitFullscreenCallBtn.addEventListener('click', exitFullscreenCall);
  fsMuteBtn.addEventListener('click', () => { muteBtn.click(); syncCallButtons(); });
  fsCameraBtn.addEventListener('click', () => { cameraBtn.click(); });
  fsSwitchCameraBtn.addEventListener('click', () => { switchCameraBtn.click(); });
  fsScreenshareBtn.addEventListener('click', () => { screenshareBtn.click(); });
  fsHangupBtn.addEventListener('click', () => { hangUp(); });

  const ICE_SERVERS = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
    // If calls still fail to connect across different mobile networks, add a TURN
    // server here, e.g.: { urls: 'turn:your-turn-host:3478', username: '...', credential: '...' }
  ];

  const callState = {
    room: null,
    localStream: null,
    peers: new Map(),
    peerMeta: new Map(),
    names: new Map(),
    muted: false,
    cameraOn: false,
  };

  function isPolitePeer(peerSid) {
    return (socket.id || '') < peerSid;
  }

  function hasActiveRemoteVideo(peerSid) {
    const pc = callState.peers.get(peerSid);
    if (!pc) return false;
    return pc.getTransceivers().some((t) => {
      const tr = t.receiver && t.receiver.track;
      if (!tr || tr.kind !== 'video' || tr.readyState === 'ended') return false;
      const dir = t.currentDirection || t.direction;
      return dir === 'sendonly' || dir === 'sendrecv';
    });
  }

  function updateRemoteVideoVisibility(peerSid) {
    const mediaEl = document.getElementById('call-media-' + peerSid);
    if (!mediaEl) return;
    mediaEl.classList.toggle('audio-only-tile', !hasActiveRemoteVideo(peerSid));
  }

  async function flushPendingCandidates(peerSid) {
    const pc = callState.peers.get(peerSid);
    const meta = callState.peerMeta.get(peerSid);
    if (!pc || !meta || !pc.remoteDescription || !meta.pendingCandidates.length) return;
    const queue = meta.pendingCandidates.splice(0);
    for (const candidate of queue) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (e) {}
    }
  }

  async function renegotiatePeer(peerSid) {
    const pc = callState.peers.get(peerSid);
    const meta = callState.peerMeta.get(peerSid);
    if (!pc || !meta || pc.signalingState === 'closed') return;
    if (pc.signalingState !== 'stable' || meta.makingOffer) {
      meta.needsRenegotiate = true;
      return;
    }
    meta.makingOffer = true;
    meta.needsRenegotiate = false;
    try {
      const offer = await pc.createOffer();
      if (pc.signalingState !== 'stable') {
        meta.needsRenegotiate = true;
        return;
      }
      await pc.setLocalDescription(offer);
      socket.emit('call_signal', {
        room: callState.room, to: peerSid, type: 'offer', sdp: pc.localDescription,
      });
    } catch (e) {
      // Ignore if peer closed mid-negotiation
    } finally {
      meta.makingOffer = false;
    }
  }

  async function renegotiateAllPeers() {
    for (const peerSid of [...callState.peers.keys()]) {
      await renegotiatePeer(peerSid);
    }
  }

  async function setOutgoingVideoTrack(newTrack) {
    for (const [peerSid, pc] of callState.peers) {
      const activeSender = pc.getSenders().find((s) => s.track && s.track.kind === 'video');
      if (activeSender) {
        await activeSender.replaceTrack(newTrack);
        continue;
      }
      const reusable = pc.getTransceivers().find(
        (t) => t.receiver && t.receiver.track && t.receiver.track.kind === 'video' && !t.sender.track
      );
      if (reusable) {
        await reusable.sender.replaceTrack(newTrack);
        reusable.direction = 'sendrecv';
      } else {
        pc.addTrack(newTrack, callState.localStream);
      }
      await renegotiatePeer(peerSid);
    }
  }

  async function removeOutgoingVideoTrack() {
    for (const [peerSid, pc] of callState.peers) {
      const senders = pc.getSenders().filter((s) => s.track && s.track.kind === 'video');
      if (!senders.length) continue;
      senders.forEach((s) => pc.removeTrack(s));
      await renegotiatePeer(peerSid);
    }
  }

  function updateCallUI() {
    const inCallHere = callState.room === activeRoom && callState.room !== null;
    callBar.style.display = inCallHere ? 'flex' : 'none';
    callBtn.classList.toggle('active', inCallHere);
  }

  callBtn.addEventListener('click', async () => {
    if (!activeRoom) return;
    if (callState.room === activeRoom) return;
    if (callState.room && callState.room !== activeRoom) {
      alert('Спочатку заверши поточний дзвінок в іншому чаті.');
      return;
    }
    await startCall(activeRoom);
  });

  hangupBtn.addEventListener('click', hangUp);

  muteBtn.addEventListener('click', () => {
    if (!callState.localStream) return;
    callState.muted = !callState.muted;
    callState.localStream.getAudioTracks().forEach((t) => (t.enabled = !callState.muted));
    const icon = callState.muted ? MIC_OFF_ICON : MIC_ON_ICON;
    muteBtnIcon.src = icon;
    fsMuteBtnIcon.src = icon;
  });

  cameraBtn.addEventListener('click', async () => {
    if (!callState.localStream) return;
    if (!callState.cameraOn) {
      const wasScreenSharing = isScreenSharing;
      if (wasScreenSharing) {
        callState.localStream.getVideoTracks().forEach((t) => {
          callState.localStream.removeTrack(t);
          t.stop();
        });
        isScreenSharing = false;
        screenshareBtn.classList.remove('active');
        fsScreenshareBtn.classList.remove('active');
      }
      try {
        const camStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: cameraFacingMode },
        });
        const videoTrack = camStream.getVideoTracks()[0];
        callState.localStream.addTrack(videoTrack);
        showLocalVideoPreview();
        await setOutgoingVideoTrack(videoTrack);

        callState.cameraOn = true;
        cameraBtnIcon.src = CAMERA_ON_ICON;
        fsCameraBtnIcon.src = CAMERA_ON_ICON;
        setSwitchCameraVisible(true);
      } catch (err) {
        if (wasScreenSharing) {
          hideLocalVideoPreview();
          await removeOutgoingVideoTrack();
        }
        alert('Не вдалось увімкнути камеру.');
      }
    } else {
      callState.localStream.getVideoTracks().forEach((t) => {
        callState.localStream.removeTrack(t);
        t.stop();
      });
      hideLocalVideoPreview();
      await removeOutgoingVideoTrack();

      callState.cameraOn = false;
      cameraBtnIcon.src = CAMERA_OFF_ICON;
      fsCameraBtnIcon.src = CAMERA_OFF_ICON;
      setSwitchCameraVisible(false);
    }
  });

  switchCameraBtn.addEventListener('click', async () => {
    if (!callState.cameraOn) return;
    const nextFacingMode = cameraFacingMode === 'user' ? 'environment' : 'user';

    // Release the current camera FIRST — most phones only allow one active
    // camera stream at a time, so requesting a new one while the old track
    // is still live gets rejected by the OS/browser.
    const oldTrack = callState.localStream.getVideoTracks()[0];
    if (oldTrack) {
      callState.localStream.removeTrack(oldTrack);
      oldTrack.stop();
    }

    try {
      const camStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: nextFacingMode },
      });
      const newTrack = camStream.getVideoTracks()[0];
      cameraFacingMode = nextFacingMode;
      callState.localStream.addTrack(newTrack);
      showLocalVideoPreview();

      for (const pc of callState.peers.values()) {
        const sender = pc.getSenders().find((s) => s.track && s.track.kind === 'video');
        if (sender) await sender.replaceTrack(newTrack);
      }
    } catch (err) {
      alert('Не вдалось перемкнути камеру: ' + (err && err.message ? err.message : err));
      // Camera hardware doesn't support the other facing mode (or is busy) —
      // try to restore the original camera so the user isn't left with none.
      try {
        const fallbackStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: cameraFacingMode },
        });
        const fallbackTrack = fallbackStream.getVideoTracks()[0];
        callState.localStream.addTrack(fallbackTrack);
        showLocalVideoPreview();
        for (const pc of callState.peers.values()) {
          const sender = pc.getSenders().find((s) => s.track && s.track.kind === 'video');
          if (sender) await sender.replaceTrack(fallbackTrack);
        }
      } catch (err2) {
        hideLocalVideoPreview();
        callState.cameraOn = false;
        cameraBtnIcon.src = CAMERA_OFF_ICON;
        fsCameraBtnIcon.src = CAMERA_OFF_ICON;
        setSwitchCameraVisible(false);
        await removeOutgoingVideoTrack();
      }
    }
  });

  // ---- Screen sharing ----------------------------------------------------
  async function startScreenShare() {
    if (!callState.localStream || isScreenSharing) return;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      alert('Цей браузер не підтримує демонстрацію екрана (getDisplayMedia недоступний). Спробуй оновити Chrome або тестувати з ПК.');
      return;
    }

    let screenStream;
    try {
      screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
    } catch (err) {
      if (err && (err.name === 'NotAllowedError' || err.name === 'AbortError')) {
        return; // user cancelled the picker — not an error worth alerting about
      }
      alert('Не вдалось почати демонстрацію екрана: ' + (err && err.message ? err.message : err));
      return;
    }

    // Only one outgoing video source at a time: stop the camera if it's on.
    if (callState.cameraOn) {
      callState.localStream.getVideoTracks().forEach((t) => {
        callState.localStream.removeTrack(t);
        t.stop();
      });
      callState.cameraOn = false;
      cameraBtnIcon.src = CAMERA_OFF_ICON;
      fsCameraBtnIcon.src = CAMERA_OFF_ICON;
      setSwitchCameraVisible(false);
    }

    const screenTrack = screenStream.getVideoTracks()[0];
    isScreenSharing = true;
    screenshareBtn.classList.add('active');
    fsScreenshareBtn.classList.add('active');
    callState.localStream.addTrack(screenTrack);
    showLocalVideoPreview();
    await setOutgoingVideoTrack(screenTrack);
    syncCallButtons();

    // The browser's own "Stop sharing" bar can end this outside our UI —
    // catch that and clean up the same way as clicking our button would.
    screenTrack.addEventListener('ended', () => stopScreenShare());
  }

  async function stopScreenShare() {
    if (!isScreenSharing || !callState.localStream) return;

    callState.localStream.getVideoTracks().forEach((t) => {
      callState.localStream.removeTrack(t);
      t.stop();
    });
    hideLocalVideoPreview();
    isScreenSharing = false;
    screenshareBtn.classList.remove('active');
    fsScreenshareBtn.classList.remove('active');
    await removeOutgoingVideoTrack();
    syncCallButtons();
  }

  screenshareBtn.addEventListener('click', () => {
    if (isScreenSharing) stopScreenShare(); else startScreenShare();
  });

  function showLocalVideoPreview() {
    let el = document.getElementById('call-local-video');
    const targetContainer = getActiveVideosContainer();
    if (!el) {
      el = document.createElement('video');
      el.id = 'call-local-video';
      el.autoplay = true;
      el.playsInline = true;
      el.muted = true; // never play back your own mic through your own speaker
      el.className = 'call-remote-video call-local-video';
      targetContainer.prepend(el);
    } else if (el.parentElement !== targetContainer) {
      targetContainer.prepend(el);
    }
    el.classList.toggle('no-mirror', isScreenSharing); // don't mirror screen shares, only the selfie camera
    el.srcObject = callState.localStream;
  }

  function hideLocalVideoPreview() {
    const el = document.getElementById('call-local-video');
    if (el) el.remove();
  }

  // ---- Microphone picker (Discord-style) ---------------------------------
  const MIC_KEY = 'hosttalk_mic_device';
  const micMenu = document.getElementById('mic-menu');
  const micMenuBtn = document.getElementById('mic-menu-btn');
  const fsMicMenuBtn = document.getElementById('fs-mic-menu-btn');
  let micMenuAnchor = null;

  function currentMicTrack() {
    return callState.localStream ? callState.localStream.getAudioTracks()[0] : null;
  }

  async function listMicrophones() {
    const devices = await navigator.mediaDevices.enumerateDevices();
    let mics = devices.filter((d) => d.kind === 'audioinput' && d.deviceId !== 'communications');
    // Chrome додає віртуальний пункт "Default" — якщо є справжній дублікат, ховаємо його
    const def = mics.find((d) => d.deviceId === 'default');
    if (def && mics.some((d) => d !== def && d.groupId && d.groupId === def.groupId)) {
      mics = mics.filter((d) => d !== def);
    }
    return mics;
  }

  function cleanMicLabel(label, index) {
    if (!label) return `Мікрофон ${index + 1}`;
    return label.replace(/^(default|за замовчуванням)\s*[-–—]\s*/i, '');
  }

  // ---- Speaker (output) selection -----------------------------------------
  // setSinkId є лише в Chrome/Edge (і Android Chrome); у Safari/Firefox секцію ховаємо.
  const SPEAKER_KEY = 'hosttalk_speaker_device';
  const canPickSpeaker = typeof HTMLMediaElement !== 'undefined'
    && typeof HTMLMediaElement.prototype.setSinkId === 'function';
  let currentSinkId = localStorage.getItem(SPEAKER_KEY) || '';

  function applySink(el) {
    if (!canPickSpeaker || !currentSinkId || !el.setSinkId) return;
    el.setSinkId(currentSinkId).catch(() => {});
  }

  function applySinkToAll() {
    document.querySelectorAll('video.call-remote-video').forEach((el) => {
      if (el.id !== 'call-local-video') applySink(el);
    });
  }

  async function switchSpeaker(deviceId) {
    if (!canPickSpeaker) return;
    const els = Array.from(document.querySelectorAll('video.call-remote-video'))
      .filter((el) => el.id !== 'call-local-video');
    try {
      await Promise.all(els.map((el) => el.setSinkId(deviceId)));
    } catch (err) {
      alert('Не вдалось перемкнути динаміки: ' + (err && err.message ? err.message : err));
      return;
    }
    currentSinkId = deviceId;
    localStorage.setItem(SPEAKER_KEY, deviceId);
  }

  async function listSpeakers() {
    const devices = await navigator.mediaDevices.enumerateDevices();
    let outs = devices.filter((d) => d.kind === 'audiooutput' && d.deviceId !== 'communications');
    // Лишаємо віртуальний "Default" (він слідує за системним), а його справжній дублікат ховаємо
    const def = outs.find((d) => d.deviceId === 'default');
    if (def) outs = outs.filter((d) => d === def || !d.groupId || d.groupId !== def.groupId);
    return outs;
  }

  function addMenuTitle(text) {
    const t = document.createElement('div');
    t.className = 'mic-menu-title';
    t.textContent = text;
    micMenu.appendChild(t);
  }

  function addMenuEmpty(text) {
    const e = document.createElement('div');
    e.className = 'mic-menu-empty';
    e.textContent = text;
    micMenu.appendChild(e);
  }

  function addMenuItem(label, isSelected, onClick) {
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'mic-item' + (isSelected ? ' selected' : '');
    item.setAttribute('role', 'menuitemradio');
    item.setAttribute('aria-checked', isSelected ? 'true' : 'false');
    item.innerHTML = `
      <span class="mic-item-label">${escapeHtml(label)}</span>
      <span class="mic-item-check"><svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg></span>
    `;
    item.addEventListener('click', onClick);
    micMenu.appendChild(item);
  }

  async function renderMicMenu() {
    let mics = [];
    try { mics = await listMicrophones(); } catch (e) {}

    const track = currentMicTrack();
    const settings = track && track.getSettings ? track.getSettings() : {};
    const selectedMic = mics.find((d) => d.deviceId === settings.deviceId)
      || mics.find((d) => settings.groupId && d.groupId === settings.groupId);

    micMenu.innerHTML = '';
    addMenuTitle('Мікрофон');
    if (!mics.length) {
      addMenuEmpty('Мікрофони не знайдено.');
    } else {
      mics.forEach((d, i) => {
        addMenuItem(cleanMicLabel(d.label, i), d === selectedMic, async () => {
          closeMicMenu();
          await switchMicrophone(d.deviceId);
        });
      });
    }

    if (canPickSpeaker) {
      let outs = [];
      try { outs = await listSpeakers(); } catch (e) {}
      const selectedOut = outs.find((d) => d.deviceId === currentSinkId)
        || (!currentSinkId || currentSinkId === 'default'
              ? (outs.find((d) => d.deviceId === 'default') || outs[0])
              : null);

      addMenuTitle('Динаміки');
      if (!outs.length) {
        addMenuEmpty('Динаміки не знайдено.');
      } else {
        outs.forEach((d, i) => {
          const label = d.label ? cleanMicLabel(d.label, i) : `Динаміки ${i + 1}`;
          addMenuItem(label, d === selectedOut, async () => {
            closeMicMenu();
            await switchSpeaker(d.deviceId);
          });
        });
      }
    }
  }

  function positionMicMenu() {
    if (!micMenuAnchor) return;
    const r = micMenuAnchor.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const w = micMenu.offsetWidth;
    const h = micMenu.offsetHeight;
    let left = r.left + r.width / 2 - w / 2;
    left = Math.max(12, Math.min(left, vw - w - 12));
    // Відкриваємо вгору, якщо знизу не вистачає місця (напр. у повноекранному дзвінку)
    const spaceBelow = vh - r.bottom;
    const top = spaceBelow >= h + 12 ? r.bottom + 8 : Math.max(12, r.top - h - 8);
    micMenu.style.left = left + 'px';
    micMenu.style.top = top + 'px';
  }

  async function openMicMenu(anchor) {
    if (!callState.localStream) return;
    micMenuAnchor = anchor;
    anchor.classList.add('open');
    micMenu.style.visibility = 'hidden';
    micMenu.style.display = 'block';
    await renderMicMenu();
    positionMicMenu();
    micMenu.style.visibility = 'visible';
  }

  function closeMicMenu() {
    micMenu.style.display = 'none';
    micMenuBtn.classList.remove('open');
    fsMicMenuBtn.classList.remove('open');
    micMenuAnchor = null;
  }

  function toggleMicMenu(anchor) {
    if (micMenuAnchor === anchor) closeMicMenu(); else { closeMicMenu(); openMicMenu(anchor); }
  }

  micMenuBtn.addEventListener('click', (e) => { e.stopPropagation(); toggleMicMenu(micMenuBtn); });
  fsMicMenuBtn.addEventListener('click', (e) => { e.stopPropagation(); toggleMicMenu(fsMicMenuBtn); });
  micMenu.addEventListener('click', (e) => e.stopPropagation());
  document.addEventListener('click', closeMicMenu);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMicMenu(); });
  window.addEventListener('resize', positionMicMenu);

  // Підключили/відключили навушники чи мікрофон — оновлюємо список наживо
  if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) {
    navigator.mediaDevices.addEventListener('devicechange', () => {
      if (micMenuAnchor) renderMicMenu().then(positionMicMenu);
    });
  }

  // Якщо поточний мікрофон раптово зник (висмикнули з USB) — перемикаємось на інший
  function watchMicTrack() {
    const track = currentMicTrack();
    if (!track) return;
    track.addEventListener('ended', () => {
      if (callState.localStream && currentMicTrack() === track) switchMicrophone(null);
    });
  }

  async function switchMicrophone(deviceId) {
    if (!callState.localStream) return;
    const oldTrack = currentMicTrack();
    const oldDeviceId = oldTrack && oldTrack.getSettings ? oldTrack.getSettings().deviceId : null;
    if (deviceId && oldDeviceId === deviceId) return; // уже він

    const audioConstraint = deviceId ? { deviceId: { exact: deviceId } } : true;
    let newTrack;
    let stoppedOldEarly = false;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraint });
      newTrack = stream.getAudioTracks()[0];
    } catch (err) {
      // На деяких мобільних/Bluetooth пристроях старий мікрофон блокує відкриття нового
      if (oldTrack && (err.name === 'NotReadableError' || err.name === 'AbortError')) {
        callState.localStream.removeTrack(oldTrack);
        oldTrack.stop();
        stoppedOldEarly = true;
        try {
          const retryStream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraint });
          newTrack = retryStream.getAudioTracks()[0];
        } catch (err2) {
          if (oldDeviceId) {
            try {
              const fb = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: { ideal: oldDeviceId } } });
              newTrack = fb.getAudioTracks()[0];
            } catch (_) {}
          }
          if (!newTrack) {
            alert('Не вдалось перемкнути мікрофон: ' + (err2 && err2.message ? err2.message : err2));
            return;
          }
        }
      } else {
        alert('Не вдалось перемкнути мікрофон: ' + (err && err.message ? err.message : err));
        return; // старий мікрофон лишається працювати
      }
    }

    newTrack.enabled = !callState.muted; // зберігаємо стан "вимкнено"
    if (oldTrack && !stoppedOldEarly) {
      callState.localStream.removeTrack(oldTrack);
      oldTrack.stop();
    }
    callState.localStream.addTrack(newTrack);

    // Підміняємо звук у всіх з'єднаннях без повторних переговорів
    for (const pc of callState.peers.values()) {
      const sender = pc.getSenders().find((s) => s.track && s.track.kind === 'audio');
      if (sender) { try { await sender.replaceTrack(newTrack); } catch (e) {} }
    }

    if (deviceId) localStorage.setItem(MIC_KEY, deviceId);
    watchMicTrack();
  }

  async function startCall(room) {
    try {
      const savedMic = localStorage.getItem(MIC_KEY);
      callState.localStream = await navigator.mediaDevices.getUserMedia({
        // `ideal` — якщо збережений мікрофон відключений, браузер сам візьме інший
        audio: savedMic ? { deviceId: { ideal: savedMic } } : true,
      });
      watchMicTrack();
    } catch (err) {
      alert('Не вдалось отримати доступ до мікрофона.');
      return;
    }
    callState.room = room;
    callState.muted = false;
    callState.cameraOn = false;
    muteBtnIcon.src = MIC_ON_ICON;
    fsMuteBtnIcon.src = MIC_ON_ICON;
    cameraBtnIcon.src = CAMERA_OFF_ICON;
    fsCameraBtnIcon.src = CAMERA_OFF_ICON;
    updateCallUI();
    renderCallParticipants();
    socket.emit('call_join', { room });
  }

  function resetCallPeers() {
    callState.peers.forEach((pc) => pc.close());
    callState.peers.clear();
    callState.peerMeta.clear();
    callState.names.clear();
    document.querySelectorAll('video.call-remote-video').forEach((el) => {
      if (el.id !== 'call-local-video') el.remove();
    });
    renderCallParticipants();
  }

  function hangUp() {
    if (!callState.room) return;
    pendingCallRejoinRoom = null;
    exitFullscreenCall(); // move video elements back before clearing, and close the overlay
    closeMicMenu();
    socket.emit('call_leave', { room: callState.room });
    resetCallPeers();
    if (callState.localStream) {
      callState.localStream.getTracks().forEach((t) => t.stop());
      callState.localStream = null;
    }
    callState.room = null;
    callState.cameraOn = false;
    cameraFacingMode = 'user';
    setSwitchCameraVisible(false);
    isScreenSharing = false;
    screenshareBtn.classList.remove('active');
    fsScreenshareBtn.classList.remove('active');
    callVideosEl.innerHTML = '';
    updateCallUI();
  }

  function renderCallParticipants() {
    const myName = chats[callState.room] ? chats[callState.room].name : '';
    const names = [myName + ' (ти)', ...callState.names.values()];
    callParticipantsEl.textContent = `У дзвінку (${names.length}): ` + names.join(', ');
  }

  function createPeerConnection(peerSid, room, addLocalTracks = true) {
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    const meta = {
      makingOffer: false,
      ignoreOffer: false,
      needsRenegotiate: false,
      pendingCandidates: [],
      stream: new MediaStream(),
    };
    callState.peerMeta.set(peerSid, meta);

    if (addLocalTracks && callState.localStream) {
      callState.localStream.getTracks().forEach((track) => {
        pc.addTrack(track, callState.localStream);
      });
    }

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        socket.emit('call_signal', {
          room, to: peerSid, type: 'ice-candidate', candidate: event.candidate,
        });
      }
    };

    pc.ontrack = (event) => {
      const stream = (event.streams && event.streams[0]) || meta.stream;
      if (!stream.getTracks().includes(event.track)) {
        stream.addTrack(event.track);
      }

      let mediaEl = document.getElementById('call-media-' + peerSid);
      const targetContainer = getActiveVideosContainer();
      if (!mediaEl) {
        // Always use <video> (it plays audio-only streams fine too) so that a
        // video track arriving later (e.g. camera turned on mid-call) always
        // has somewhere to render — an <audio> tag can never show video.
        mediaEl = document.createElement('video');
        mediaEl.id = 'call-media-' + peerSid;
        mediaEl.autoplay = true;
        mediaEl.playsInline = true;
        mediaEl.className = 'call-remote-video audio-only-tile';
        applySink(mediaEl);
        targetContainer.appendChild(mediaEl);
      } else if (mediaEl.parentElement !== targetContainer) {
        targetContainer.appendChild(mediaEl);
      }
      if (mediaEl.srcObject !== stream) {
        mediaEl.srcObject = stream;
      }

      if (event.track.kind === 'video') {
        mediaEl.classList.remove('audio-only-tile');
        event.track.addEventListener('ended', () => updateRemoteVideoVisibility(peerSid));
        event.track.addEventListener('mute', () => updateRemoteVideoVisibility(peerSid));
        event.track.addEventListener('unmute', () => updateRemoteVideoVisibility(peerSid));
      }
    };

    callState.peers.set(peerSid, pc);
    return pc;
  }

  function removePeer(peerSid) {
    const pc = callState.peers.get(peerSid);
    if (pc) {
      pc.close();
      callState.peers.delete(peerSid);
    }
    callState.peerMeta.delete(peerSid);
    callState.names.delete(peerSid);
    const mediaEl = document.getElementById('call-media-' + peerSid);
    if (mediaEl) mediaEl.remove();
  }

  socket.on('call_participants', async (data) => {
    if (data.room !== callState.room) return;
    for (const p of data.participants) {
      callState.names.set(p.sid, p.name);
      createPeerConnection(p.sid, data.room, true);
      await renegotiatePeer(p.sid);
    }
    renderCallParticipants();
  });

  socket.on('call_user_joined', (data) => {
    if (data.room !== callState.room) return;
    callState.names.set(data.sid, data.name);
    renderCallParticipants();
  });

  socket.on('call_user_left', (data) => {
    if (data.room !== callState.room) return;
    removePeer(data.sid);
    renderCallParticipants();
  });

  socket.on('call_signal', async (data) => {
    if (data.room !== callState.room || !callState.localStream) return;
    const peerSid = data.from;

    if (data.type === 'offer') {
      callState.names.set(peerSid, data.fromName || callState.names.get(peerSid) || '?');
      let pc = callState.peers.get(peerSid);
      const isNewPeer = !pc;
      if (!pc) pc = createPeerConnection(peerSid, data.room, false);
      const meta = callState.peerMeta.get(peerSid);

      const offerCollision = meta.makingOffer || pc.signalingState !== 'stable';
      const polite = isPolitePeer(peerSid);
      meta.ignoreOffer = !polite && offerCollision;
      if (meta.ignoreOffer) return;

      if (offerCollision && polite) {
        meta.needsRenegotiate = true;
      }

      await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
      await flushPendingCandidates(peerSid);

      let needFollowupOffer = false;
      if (isNewPeer && callState.localStream) {
        const transceivers = pc.getTransceivers();
        for (const track of callState.localStream.getTracks()) {
          const matching = transceivers.find(
            (t) => t.receiver && t.receiver.track && t.receiver.track.kind === track.kind && !t.sender.track
          );
          if (matching) {
            await matching.sender.replaceTrack(track);
            if (matching.direction === 'recvonly') matching.direction = 'sendrecv';
          } else {
            pc.addTrack(track, callState.localStream);
            needFollowupOffer = true;
          }
        }
      }

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      socket.emit('call_signal', { room: data.room, to: peerSid, type: 'answer', sdp: pc.localDescription });
      updateRemoteVideoVisibility(peerSid);
      renderCallParticipants();

      if (needFollowupOffer || (meta.needsRenegotiate && pc.signalingState === 'stable')) {
        await renegotiatePeer(peerSid);
      }
    } else if (data.type === 'answer') {
      const pc = callState.peers.get(peerSid);
      const meta = callState.peerMeta.get(peerSid);
      if (pc) {
        await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
        await flushPendingCandidates(peerSid);
        updateRemoteVideoVisibility(peerSid);
        if (meta && meta.needsRenegotiate && pc.signalingState === 'stable') {
          await renegotiatePeer(peerSid);
        }
      }
    } else if (data.type === 'ice-candidate') {
      const pc = callState.peers.get(peerSid);
      const meta = callState.peerMeta.get(peerSid);
      if (pc && data.candidate) {
        if (!pc.remoteDescription) {
          if (meta) meta.pendingCandidates.push(data.candidate);
        } else {
          try { await pc.addIceCandidate(new RTCIceCandidate(data.candidate)); } catch (e) {
            if (meta && !meta.ignoreOffer) {}
          }
        }
      }
    }
  });

  renderTabs();
  updateCallUI();
})();
