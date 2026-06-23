// ── state ────────────────────────────────────────────────────────────
let token = localStorage.getItem('token') || null;
let currentUser = localStorage.getItem('username') || null;
let tasks = [];
let currentFilter = 'all';

// ── boot ─────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
    if (token && currentUser) {
        showApp();
    } else {
        showAuth();
    }
});

// ── auth tabs ─────────────────────────────────────────────────────────
function showTab(tab) {
    const loginForm = document.getElementById('login-form');
    const registerForm = document.getElementById('register-form');
    const tabLogin = document.getElementById('tab-login');
    const tabRegister = document.getElementById('tab-register');
    clearAuthMessages();

    if (tab === 'login') {
        loginForm.classList.remove('hidden');
        registerForm.classList.add('hidden');
        tabLogin.classList.add('active');
        tabRegister.classList.remove('active');
    } else {
        loginForm.classList.add('hidden');
        registerForm.classList.remove('hidden');
        tabLogin.classList.remove('active');
        tabRegister.classList.add('active');
    }
}

function clearAuthMessages() {
    showAuthError('');
    showAuthSuccess('');
}

function showAuthError(msg) {
    const el = document.getElementById('auth-error');
    if (msg) { el.textContent = msg; el.classList.remove('hidden'); }
    else el.classList.add('hidden');
}

function showAuthSuccess(msg) {
    const el = document.getElementById('auth-success');
    if (msg) { el.textContent = msg; el.classList.remove('hidden'); }
    else el.classList.add('hidden');
}

// ── register ──────────────────────────────────────────────────────────
async function handleRegister(e) {
    e.preventDefault();
    clearAuthMessages();
    const username = document.getElementById('reg-username').value.trim();
    const password = document.getElementById('reg-password').value;

    if (password.length < 8) {
        showAuthError('Password must be at least 8 characters.');
        return;
    }

    try {
        const res = await fetch('/api/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
        });
        const data = await res.json();
        if (!res.ok) { showAuthError(data.error); return; }
        showAuthSuccess('Account created! You can now sign in.');
        document.getElementById('register-form').reset();
        setTimeout(() => showTab('login'), 1200);
    } catch {
        showAuthError('Network error. Please try again.');
    }
}

// ── login ─────────────────────────────────────────────────────────────
async function handleLogin(e) {
    e.preventDefault();
    clearAuthMessages();
    const username = document.getElementById('login-username').value.trim();
    const password = document.getElementById('login-password').value;

    try {
        const res = await fetch('/api/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password })
        });
        const data = await res.json();
        if (!res.ok) { showAuthError(data.error); return; }

        token = data.token;
        currentUser = data.username;
        localStorage.setItem('token', token);
        localStorage.setItem('username', currentUser);
        showApp();
    } catch {
        showAuthError('Network error. Please try again.');
    }
}

// ── logout ────────────────────────────────────────────────────────────
async function handleLogout() {
    try {
        await fetch('/api/logout', { method: 'POST', headers: { Authorization: token } });
    } catch { /* ignore */ }
    token = null;
    currentUser = null;
    localStorage.removeItem('token');
    localStorage.removeItem('username');
    tasks = [];
    showAuth();
}

// ── view switching ────────────────────────────────────────────────────
function showAuth() {
    document.getElementById('auth-view').classList.remove('hidden');
    document.getElementById('app-view').classList.add('hidden');
    clearAuthMessages();
}

function showApp() {
    document.getElementById('auth-view').classList.add('hidden');
    document.getElementById('app-view').classList.remove('hidden');
    document.getElementById('nav-username').textContent = currentUser;
    loadTasks();
}

// ── tasks API ─────────────────────────────────────────────────────────
async function loadTasks() {
    try {
        const res = await fetch('/api/tasks', { headers: { Authorization: token } });
        if (res.status === 401) { handleLogout(); return; }
        tasks = await res.json();
        renderTasks();
    } catch {
        showTaskError('Failed to load tasks.');
    }
}

async function handleAddTask(e) {
    e.preventDefault();
    const title = document.getElementById('task-title').value.trim();
    const description = document.getElementById('task-desc').value.trim();

    if (!title) { showTaskError('Please enter a task title.'); return; }

    try {
        const res = await fetch('/api/tasks', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: token },
            body: JSON.stringify({ title, description })
        });
        const data = await res.json();
        if (!res.ok) { showTaskError(data.error); return; }

        tasks.unshift(data);
        document.getElementById('task-form').reset();
        hideTaskError();
        renderTasks();
    } catch {
        showTaskError('Failed to add task.');
    }
}

async function toggleComplete(id) {
    const task = tasks.find(t => t.id === id);
    if (!task) return;

    try {
        const res = await fetch(`/api/tasks/${id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json', Authorization: token },
            body: JSON.stringify({ completed: !task.completed })
        });
        if (!res.ok) return;
        const updated = await res.json();
        const i = tasks.findIndex(t => t.id === id);
        tasks[i] = updated;
        renderTasks();
    } catch { /* ignore */ }
}

async function saveEdit(id) {
    const titleEl = document.getElementById(`edit-title-${id}`);
    const descEl = document.getElementById(`edit-desc-${id}`);
    const title = titleEl.value.trim();
    const description = descEl.value.trim();

    if (!title) { titleEl.style.borderColor = 'var(--danger)'; return; }

    try {
        const res = await fetch(`/api/tasks/${id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json', Authorization: token },
            body: JSON.stringify({ title, description })
        });
        if (!res.ok) return;
        const updated = await res.json();
        const i = tasks.findIndex(t => t.id === id);
        tasks[i] = updated;
        renderTasks();
    } catch { /* ignore */ }
}

async function deleteTask(id) {
    try {
        const res = await fetch(`/api/tasks/${id}`, {
            method: 'DELETE',
            headers: { Authorization: token }
        });
        if (!res.ok) return;
        tasks = tasks.filter(t => t.id !== id);
        renderTasks();
    } catch { /* ignore */ }
}

// ── filter ────────────────────────────────────────────────────────────
function setFilter(filter, btn) {
    currentFilter = filter;
    document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    renderTasks();
}

// ── render ────────────────────────────────────────────────────────────
function renderTasks() {
    const total = tasks.length;
    const done = tasks.filter(t => t.completed).length;
    document.getElementById('stat-total').textContent = total;
    document.getElementById('stat-active').textContent = total - done;
    document.getElementById('stat-done').textContent = done;

    let filtered = tasks;
    if (currentFilter === 'active') filtered = tasks.filter(t => !t.completed);
    if (currentFilter === 'completed') filtered = tasks.filter(t => t.completed);

    const list = document.getElementById('task-list');

    if (filtered.length === 0) {
        list.innerHTML = `
            <div class="empty-state">
                <svg width="48" height="48" viewBox="0 0 48 48" fill="none">
                    <rect width="48" height="48" rx="14" fill="#e0e7ff"/>
                    <path d="M16 24h16M16 18h16M16 30h10" stroke="#6366f1" stroke-width="2.5" stroke-linecap="round"/>
                </svg>
                <p>${currentFilter === 'all' ? 'No tasks yet. Add your first one above!' : 'No ' + currentFilter + ' tasks.'}</p>
            </div>`;
        return;
    }

    list.innerHTML = filtered.map(task => {
        const date = new Date(task.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        return `
        <div class="task-card${task.completed ? ' completed' : ''}" id="card-${task.id}">
            <div class="task-header">
                <div class="task-check${task.completed ? ' checked' : ''}" onclick="toggleComplete('${task.id}')"></div>
                <div class="task-body">
                    <div class="task-title">${escapeHtml(task.title)}</div>
                    ${task.description ? `<div class="task-desc">${escapeHtml(task.description)}</div>` : ''}
                    <div class="task-meta">${date}</div>
                </div>
                <div class="task-actions">
                    <button class="btn-icon edit" title="Edit" onclick="openEdit('${task.id}')">&#9998;</button>
                    <button class="btn-icon delete" title="Delete" onclick="deleteTask('${task.id}')">&#128465;</button>
                </div>
            </div>
            <div class="edit-form hidden" id="edit-${task.id}">
                <input type="text" id="edit-title-${task.id}" value="${escapeHtml(task.title)}" placeholder="Title"/>
                <textarea id="edit-desc-${task.id}" placeholder="Description" rows="2">${escapeHtml(task.description)}</textarea>
                <div class="edit-actions">
                    <button class="btn-save" onclick="saveEdit('${task.id}')">Save</button>
                    <button class="btn-cancel" onclick="closeEdit('${task.id}')">Cancel</button>
                </div>
            </div>
        </div>`;
    }).join('');
}

function openEdit(id) {
    document.getElementById(`edit-${id}`).classList.remove('hidden');
}

function closeEdit(id) {
    document.getElementById(`edit-${id}`).classList.add('hidden');
}

function showTaskError(msg) {
    const el = document.getElementById('task-error');
    el.textContent = msg;
    el.classList.remove('hidden');
}

function hideTaskError() {
    document.getElementById('task-error').classList.add('hidden');
}

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}
