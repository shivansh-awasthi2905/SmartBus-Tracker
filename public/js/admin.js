/*
 * Admin dashboard code.
 * The page has three main parts: buses, notice recipients, and notices.
 */

if (!isAdmin()) {
  window.location.href = '/login.html';
}

let buses = [];
let boardItems = [];
let notices = [];
let recipients = [];

startAdminPage();

function startAdminPage() {
  loadDashboard();
  loadRecipients();
  loadNotices();
  setupRecipientInput();

  setInterval(function () {
    loadDashboard();
    loadNotices();
  }, 5000);
}

// --------------------
// Bus table and stats
// --------------------

async function loadDashboard() {
  try {
    buses = await fetchAPI('/api/buses');
    boardItems = await fetchAPI('/api/tracking/board');

    renderBusTable();
    renderStats();
  } catch (error) {
    showToast('Failed to load buses: ' + error.message, 'error');
  }
}

function renderStats() {
  const activeStatuses = ['In Transit', 'Departed', 'Arriving'];

  document.getElementById('stat-total').textContent = buses.length;
  document.getElementById('stat-active').textContent = boardItems.filter(bus => activeStatuses.includes(bus.status)).length;
  document.getElementById('stat-delayed').textContent = boardItems.filter(bus => bus.status === 'Delayed').length;
  document.getElementById('stat-completed').textContent = boardItems.filter(bus => bus.status === 'Completed').length;
}

function renderBusTable() {
  const tableBody = document.getElementById('bus-table-body');

  if (!buses.length) {
    tableBody.innerHTML = emptyTableRow(5, 'No buses found.');
    return;
  }

  const boardMap = makeBoardMap();
  tableBody.innerHTML = buses.map(bus => createBusTableRow(bus, boardMap)).join('');
}

function makeBoardMap() {
  const boardMap = {};

  boardItems.forEach(item => {
    boardMap[item._id] = item;
  });

  return boardMap;
}

function createBusTableRow(bus, boardMap) {
  const route = bus.route || bus.routeId || {};
  const boardInfo = boardMap[bus._id] || {};
  const status = boardInfo.status || bus.status || 'Not Yet Started';

  return `
    <tr>
      <td><div class="bus-num">${escapeHtml(bus.busNumber)}</div></td>
      <td>${escapeHtml(route.routeName || 'Unknown route')}</td>
      <td>${formatTime(bus.departureTime)}</td>
      <td><span class="badge ${getStatusBadgeClass(status)}">${escapeHtml(status)}</span></td>
      <td>
        <div class="delay-inline">
          <input type="number" min="0" max="120" id="delay-${bus._id}" value="${bus.delayMinutes || 0}">
          <button class="action-btn" onclick="injectDelay('${bus._id}')">Set</button>
        </div>
      </td>
    </tr>
  `;
}

async function injectDelay(busId) {
  const input = document.getElementById(`delay-${busId}`);
  const delayMinutes = Number(input.value);

  if (Number.isNaN(delayMinutes) || delayMinutes < 0 || delayMinutes > 120) {
    showToast('Delay must be between 0 and 120 minutes.', 'error');
    return;
  }

  try {
    await fetchWithAuth(`/api/buses/${busId}/delay`, {
      method: 'PATCH',
      body: JSON.stringify({ delayMinutes })
    });

    showToast('Delay updated.', 'success');
    loadDashboard();
  } catch (error) {
    showToast('Could not update delay: ' + error.message, 'error');
  }
}

// --------------------
// Email recipients
// --------------------

async function loadRecipients() {
  try {
    recipients = await fetchWithAuth('/api/notices/recipients');
    renderRecipientTable();
  } catch (error) {
    console.error('Failed to load recipients:', error);
  }
}

function renderRecipientTable() {
  const tableBody = document.getElementById('recipient-table-body');
  if (!tableBody) return;

  if (!recipients.length) {
    tableBody.innerHTML = emptyTableRow(2, 'No email recipients found.');
    return;
  }

  tableBody.innerHTML = recipients.map(recipient => `
    <tr>
      <td class="recipient-email">${escapeHtml(recipient.email)}</td>
      <td>${formatDateTime(recipient.subscribedAt || recipient.createdAt)}</td>
    </tr>
  `).join('');
}

function setupRecipientInput() {
  const emailInput = document.getElementById('recipient-email');
  if (!emailInput) return;

  emailInput.addEventListener('keydown', function (event) {
    if (event.key === 'Enter') {
      addRecipient();
    }
  });
}

async function addRecipient() {
  const emailInput = document.getElementById('recipient-email');
  const email = emailInput.value.trim();

  if (!isValidEmail(email)) {
    showToast('Please enter a valid email address.', 'error');
    return;
  }

  try {
    await fetchWithAuth('/api/notices/recipients', {
      method: 'POST',
      body: JSON.stringify({ email })
    });

    emailInput.value = '';
    showToast('Email added.', 'success');
    loadRecipients();
  } catch (error) {
    showToast('Could not add email: ' + error.message, 'error');
  }
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// --------------------
// Notices
// --------------------

async function loadNotices() {
  try {
    notices = await fetchAPI('/api/notices');
    renderNoticeTable();
  } catch (error) {
    console.error('Failed to load notices:', error);
  }
}

function renderNoticeTable() {
  const tableBody = document.getElementById('notice-table-body');
  if (!tableBody) return;

  if (!notices.length) {
    tableBody.innerHTML = emptyTableRow(3, 'No notices found.');
    return;
  }

  tableBody.innerHTML = notices.map(notice => `
    <tr>
      <td><strong>${escapeHtml(notice.title)}</strong></td>
      <td>${escapeHtml(notice.message)}</td>
      <td>${formatDateTime(notice.createdAt)}</td>
    </tr>
  `).join('');
}

async function createNotice() {
  const titleInput = document.getElementById('notice-title');
  const messageInput = document.getElementById('notice-message');
  const title = titleInput.value.trim();
  const message = messageInput.value.trim();

  if (!title || !message) {
    showToast('Title and message are required.', 'error');
    return;
  }

  try {
    const result = await fetchWithAuth('/api/notices', {
      method: 'POST',
      body: JSON.stringify({ title, message })
    });

    titleInput.value = '';
    messageInput.value = '';
    showEmailResult(result.email);
    loadNotices();
  } catch (error) {
    showToast('Could not create notice: ' + error.message, 'error');
  }
}

function showEmailResult(emailStatus) {
  if (!emailStatus) {
    showToast('Notice created.', 'success');
    return;
  }

  if (emailStatus.sent) {
    showToast('Notice created and email sent.', 'success');
    return;
  }

  if (emailStatus.skipped) {
    showToast('Notice created. ' + emailStatus.message, 'info');
    return;
  }

  showToast('Notice created, but email failed: ' + emailStatus.message, 'error');
}

function emptyTableRow(columnCount, message) {
  return `
    <tr>
      <td colspan="${columnCount}" class="empty-table-cell">${escapeHtml(message)}</td>
    </tr>
  `;
}

// --------------------
// Simulation Controls
// --------------------

function setSimBusy(busy, message) {
  const badge = document.getElementById('sim-status-badge');
  const log = document.getElementById('sim-log');
  const resetBtn = document.getElementById('btn-reset-sim');
  const seedBtn = document.getElementById('btn-seed-db');

  if (busy) {
    badge.textContent = 'RUNNING';
    badge.className = 'badge badge-active';
    if (log) log.textContent = message || '';
    if (resetBtn) resetBtn.disabled = true;
    if (seedBtn) seedBtn.disabled = true;
  } else {
    badge.textContent = 'IDLE';
    badge.className = 'badge badge-muted';
    if (resetBtn) resetBtn.disabled = false;
    if (seedBtn) seedBtn.disabled = false;
  }
}

async function resetSimulation() {
  if (!confirm('Reset all simulations to fast demo mode (5-minute journeys from now)?')) return;

  setSimBusy(true, 'Resetting simulations…');

  try {
    const result = await fetchWithAuth('/api/buses/reset', { method: 'POST' });
    const log = document.getElementById('sim-log');
    if (log) log.textContent = '✓ ' + (result.message || 'Reset complete.');
    showToast('Simulation reset — buses restarted.', 'success');
    loadDashboard();
  } catch (error) {
    const log = document.getElementById('sim-log');
    if (log) log.textContent = '✗ ' + error.message;
    showToast('Reset failed: ' + error.message, 'error');
  } finally {
    setSimBusy(false);
  }
}

async function seedDatabase() {
  if (!confirm('Re-seed the database from the LNMIIT website? This will overwrite existing schedule data.')) return;

  setSimBusy(true, 'Seeding database from LNMIIT website… this may take a few seconds.');

  try {
    const result = await fetchWithAuth('/api/buses/seed', { method: 'POST' });
    const log = document.getElementById('sim-log');
    if (log) log.textContent = '✓ ' + (result.message || 'Seeding complete.');
    showToast('Database re-seeded successfully.', 'success');
    loadDashboard();
  } catch (error) {
    const log = document.getElementById('sim-log');
    if (log) log.textContent = '✗ ' + error.message;
    showToast('Seed failed: ' + error.message, 'error');
  } finally {
    setSimBusy(false);
  }
}
