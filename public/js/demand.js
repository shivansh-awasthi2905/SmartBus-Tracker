/*
 * Bus Demand Analysis — Admin Frontend Logic
 * Handles CSV upload, demand analysis, alert display, and bus creation.
 */

let demandAlerts = [];
let uploadedCSVData = null;
let currentAlertFilter = 'pending';

initDemandSection();

function initDemandSection() {
  setupDragDrop();
  loadDemandAlerts();
  loadCalendarPeriods();

  // Refresh alerts every 15 seconds
  setInterval(loadDemandAlerts, 15000);
}

// ──────────────────────────────────────────
// CSV Upload
// ──────────────────────────────────────────

function setupDragDrop() {
  const zone = document.getElementById('demand-upload-zone');
  if (!zone) return;

  zone.addEventListener('dragover', function (e) {
    e.preventDefault();
    zone.classList.add('dragover');
  });

  zone.addEventListener('dragleave', function () {
    zone.classList.remove('dragover');
  });

  zone.addEventListener('drop', function (e) {
    e.preventDefault();
    zone.classList.remove('dragover');
    const files = e.dataTransfer.files;
    if (files.length > 0) handleFileSelect(files[0]);
  });
}

function onCSVFileSelect(event) {
  const file = event.target.files[0];
  if (file) handleFileSelect(file);
}

function handleFileSelect(file) {
  if (!file.name.endsWith('.csv')) {
    showToast('Please select a CSV file.', 'error');
    return;
  }

  const nameEl = document.getElementById('upload-file-name');
  if (nameEl) {
    nameEl.textContent = '📎 ' + file.name;
    nameEl.classList.add('visible');
  }

  const reader = new FileReader();
  reader.onload = function (e) {
    uploadedCSVData = e.target.result;
    showToast('File loaded: ' + file.name, 'info');
  };
  reader.readAsText(file);
}

async function uploadCSV() {
  if (!uploadedCSVData) {
    showToast('Please select a CSV file first.', 'error');
    return;
  }

  const btn = document.getElementById('btn-upload-csv');
  if (btn) btn.disabled = true;

  try {
    const result = await fetchWithAuth('/api/demand/upload', {
      method: 'POST',
      body: JSON.stringify({ csvData: uploadedCSVData })
    });

    showUploadResult(result);
    showToast('CSV uploaded — ' + result.totalRows + ' rows processed.', 'success');
    uploadedCSVData = null;

    const nameEl = document.getElementById('upload-file-name');
    if (nameEl) {
      nameEl.textContent = '';
      nameEl.classList.remove('visible');
    }

    const fileInput = document.getElementById('csv-file-input');
    if (fileInput) fileInput.value = '';
  } catch (error) {
    showToast('Upload failed: ' + error.message, 'error');
  } finally {
    if (btn) btn.disabled = false;
  }
}

function showUploadResult(result) {
  const container = document.getElementById('upload-result');
  if (!container) return;

  container.classList.add('visible');

  const totalErrors = (result.parseErrors || []).length + (result.insertErrors || []).length;

  container.innerHTML = `
    <div class="upload-result-grid">
      <div class="upload-result-stat success">
        <span class="stat-num">${result.inserted || 0}</span>
        <span class="stat-lbl">New Entries</span>
      </div>
      <div class="upload-result-stat warning">
        <span class="stat-num">${result.updated || 0}</span>
        <span class="stat-lbl">Updated</span>
      </div>
      <div class="upload-result-stat">
        <span class="stat-num">${result.totalRows || 0}</span>
        <span class="stat-lbl">Total Rows</span>
      </div>
      <div class="upload-result-stat ${totalErrors > 0 ? 'error' : ''}">
        <span class="stat-num">${totalErrors}</span>
        <span class="stat-lbl">Errors</span>
      </div>
    </div>
    ${totalErrors > 0 ? renderErrors(result.parseErrors, result.insertErrors) : ''}
  `;
}

function renderErrors(parseErrors, insertErrors) {
  const all = [...(parseErrors || []), ...(insertErrors || [])];
  if (all.length === 0) return '';

  return `
    <ol class="upload-errors-list">
      ${all.map(err => `<li>${escapeHtml(err)}</li>`).join('')}
    </ol>
  `;
}

// ──────────────────────────────────────────
// Demand Analysis
// ──────────────────────────────────────────

async function runDemandAnalysis() {
  const btn = document.getElementById('btn-analyze-demand');
  if (btn) {
    btn.disabled = true;
    btn.textContent = '⏳ Analyzing…';
  }

  try {
    const result = await fetchWithAuth('/api/demand/analyze', { method: 'POST' });

    showToast(
      result.oversubscribedSlots > 0
        ? `Analysis complete — ${result.oversubscribedSlots} slot(s) need extra buses!`
        : 'Analysis complete — all slots within capacity.',
      result.oversubscribedSlots > 0 ? 'error' : 'success'
    );

    showAnalysisSummary(result);
    loadDemandAlerts();
  } catch (error) {
    showToast('Analysis failed: ' + error.message, 'error');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = '📊 Analyze Demand';
    }
  }
}

function showAnalysisSummary(result) {
  const container = document.getElementById('analysis-summary');
  if (!container) return;

  container.classList.add('visible');
  container.innerHTML = `
    <div class="upload-result-grid">
      <div class="upload-result-stat">
        <span class="stat-num">${result.totalSlots}</span>
        <span class="stat-lbl">Total Slots</span>
      </div>
      <div class="upload-result-stat ${result.oversubscribedSlots > 0 ? 'error' : 'success'}">
        <span class="stat-num">${result.oversubscribedSlots}</span>
        <span class="stat-lbl">Need Extra Buses</span>
      </div>
    </div>
  `;
}

// ──────────────────────────────────────────
// Demand Alerts
// ──────────────────────────────────────────

async function loadDemandAlerts() {
  try {
    demandAlerts = await fetchWithAuth('/api/demand/alerts?status=' + currentAlertFilter);
    renderDemandAlerts();
  } catch (error) {
    console.error('Failed to load demand alerts:', error);
  }
}

function filterAlerts(status) {
  currentAlertFilter = status;

  document.querySelectorAll('.alert-filter-tab').forEach(function (tab) {
    tab.classList.toggle('active', tab.dataset.status === status);
  });

  loadDemandAlerts();
}

function renderDemandAlerts() {
  const container = document.getElementById('demand-alerts-container');
  if (!container) return;

  if (demandAlerts.length === 0) {
    container.innerHTML = `
      <div class="demand-empty">
        <div class="demand-empty-icon">${currentAlertFilter === 'pending' ? '✅' : '📋'}</div>
        <div>${currentAlertFilter === 'pending'
          ? 'No pending alerts — all slots within capacity.'
          : 'No ' + currentAlertFilter + ' alerts found.'
        }</div>
      </div>
    `;
    return;
  }

  container.innerHTML = demandAlerts.map(renderAlertCard).join('');
}

function renderAlertCard(alert) {
  const dateStr = formatAlertDate(alert.date);
  const demandPercent = Math.min(100, Math.round((alert.totalDemand / Math.max(1, alert.existingCapacity)) * 100));
  const isPending = alert.status === 'pending';

  const directionEmoji = alert.direction === 'College to City' ? '🏫 → 🏙️' : '🏙️ → 🏫';
  const directionLabel = alert.direction === 'College to City'
    ? 'LNMIIT → Raja Park → Ajmeri Gate'
    : 'Ajmeri Gate → Raja Park → LNMIIT';

  return `
    <div class="demand-alert-card ${alert.status}">
      <div class="alert-icon">${isPending ? '⚠️' : (alert.status === 'resolved' ? '✅' : '➖')}</div>
      <div class="alert-body">
        <div class="alert-headline">
          ${alert.extraBusesNeeded} extra bus${alert.extraBusesNeeded > 1 ? 'es' : ''} required
          <span class="alert-badge ${alert.status}">${alert.status}</span>
        </div>
        <div class="alert-meta">
          <div class="alert-meta-item">
            <span class="meta-icon">📅</span>
            <span>${dateStr}</span>
          </div>
          <div class="alert-meta-item">
            <span class="meta-icon">🕐</span>
            <span>${escapeHtml(alert.timeSlot)}</span>
          </div>
          <div class="alert-meta-item">
            <span class="meta-icon">${directionEmoji.split(' ')[0]}</span>
            <span>${escapeHtml(directionLabel)}</span>
          </div>
        </div>
        <div class="alert-demand-bar">
          <div class="alert-demand-fill" style="width: ${demandPercent}%"></div>
        </div>
        <div class="alert-demand-text">
          👥 ${alert.totalDemand} students requested &nbsp;|&nbsp; 
          🚌 ${alert.existingCapacity} capacity (${Math.floor(alert.existingCapacity / 40)} existing bus${Math.floor(alert.existingCapacity / 40) !== 1 ? 'es' : ''})
          &nbsp;|&nbsp; +${alert.extraStudents} overflow
        </div>
        ${isPending ? `
          <div class="alert-actions">
            <button class="btn btn-sm btn-add-bus" onclick="addBusFromAlert('${alert._id}')">
              🚌 Add Bus
            </button>
            <button class="btn btn-sm btn-dismiss" onclick="dismissAlert('${alert._id}')">
              Dismiss
            </button>
          </div>
        ` : ''}
      </div>
    </div>
  `;
}

function formatAlertDate(dateStr) {
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return '--';
  return date.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
}

// ──────────────────────────────────────────
// Alert Actions
// ──────────────────────────────────────────

async function addBusFromAlert(alertId) {
  if (!confirm('Add an extra bus for this slot? This will create a new bus entry in the schedule.')) return;

  try {
    const result = await fetchWithAuth(`/api/demand/alerts/${alertId}/add-bus`, { method: 'POST' });
    showToast('Extra bus created: ' + result.bus.busNumber, 'success');
    loadDemandAlerts();
    loadDashboard();
  } catch (error) {
    showToast('Failed to add bus: ' + error.message, 'error');
  }
}

async function dismissAlert(alertId) {
  if (!confirm('Dismiss this alert? No bus will be added.')) return;

  try {
    await fetchWithAuth(`/api/demand/alerts/${alertId}/dismiss`, { method: 'POST' });
    showToast('Alert dismissed.', 'info');
    loadDemandAlerts();
  } catch (error) {
    showToast('Failed to dismiss alert: ' + error.message, 'error');
  }
}

// ──────────────────────────────────────────
// Clear All Demand Data
// ──────────────────────────────────────────

async function clearDemandData() {
  if (!confirm('Clear ALL demand data and alerts? This cannot be undone.')) return;

  try {
    await fetchWithAuth('/api/demand/clear', { method: 'DELETE' });
    showToast('All demand data cleared.', 'success');
    loadDemandAlerts();

    const uploadResult = document.getElementById('upload-result');
    if (uploadResult) {
      uploadResult.classList.remove('visible');
      uploadResult.innerHTML = '';
    }

    const analysisSummary = document.getElementById('analysis-summary');
    if (analysisSummary) {
      analysisSummary.classList.remove('visible');
      analysisSummary.innerHTML = '';
    }
  } catch (error) {
    showToast('Failed to clear data: ' + error.message, 'error');
  }
}

// ──────────────────────────────────────────
// Calendar Periods
// ──────────────────────────────────────────

async function loadCalendarPeriods() {
  try {
    const periods = await fetchWithAuth('/api/demand/calendar');
    renderCalendarPeriods(periods);
  } catch (error) {
    console.error('Failed to load calendar periods:', error);
  }
}

function renderCalendarPeriods(periods) {
  const container = document.getElementById('calendar-periods-list');
  if (!container) return;

  if (!periods || periods.length === 0) {
    container.innerHTML = '<div class="demand-empty">No holiday periods configured.</div>';
    return;
  }

  container.innerHTML = periods.map(function (period) {
    return `
      <div class="calendar-period-card">
        <div class="period-icon">📅</div>
        <div class="period-info">
          <div class="period-name">${escapeHtml(period.name)}</div>
          <div class="period-dates">${escapeHtml(period.startDate)} → ${escapeHtml(period.endDate)}</div>
        </div>
      </div>
    `;
  }).join('');
}

// ──────────────────────────────────────────
// Sample CSV Generator
// ──────────────────────────────────────────

function downloadSampleCSV() {
  const formatDate = (date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
  };

  const firstDate = new Date();
  firstDate.setDate(firstDate.getDate() + 1);

  const secondDate = new Date();
  secondDate.setDate(secondDate.getDate() + 2);

  const dayOne = formatDate(firstDate);
  const dayTwo = formatDate(secondDate);

  const csv = [
    'email,departure_date,time,direction',
    `student1@lnmiit.ac.in,${dayOne},08:00 AM,College to City`,
    `student2@lnmiit.ac.in,${dayOne},08:00 AM,College to City`,
    `student3@lnmiit.ac.in,${dayOne},10:00 AM,College to City`,
    `student4@lnmiit.ac.in,${dayOne},08:00 AM,City to College`,
    `student5@lnmiit.ac.in,${dayTwo},06:00 AM,College to City`,
    `student6@lnmiit.ac.in,${dayTwo},08:00 AM,College to City`,
    `student7@lnmiit.ac.in,${dayTwo},08:00 AM,College to City`,
    `student8@lnmiit.ac.in,${dayTwo},08:00 AM,College to City`,
    `student9@lnmiit.ac.in,${dayTwo},08:00 AM,College to City`,
    `student10@lnmiit.ac.in,${dayTwo},08:00 AM,College to City`
  ].join('\n');

  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'sample_travel_demand.csv';
  a.click();
  URL.revokeObjectURL(url);
}
