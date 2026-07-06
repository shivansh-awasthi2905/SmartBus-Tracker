/*
 * Departure board page.
 * This file loads buses, filters them, and prints rows on the screen.
 */

let buses = [];
let selectedFilter = 'all';
let searchText = '';
let openBusIds = new Set();

const boardBody = document.getElementById('board-body');
const searchInput = document.getElementById('search-input');
const clockTime = document.getElementById('clock-time');
const clockDate = document.getElementById('clock-date');
const updateDot = document.getElementById('update-dot');

startBoardPage();

function startBoardPage() {
  updateClock();
  loadBoard();
  loadLatestNotice();
  setupFilterButtons();
  setupSearch();

  setInterval(updateClock, 1000);
  setInterval(loadBoard, 5000);
  setInterval(loadLatestNotice, 5000);
}

function updateClock() {
  const now = new Date();

  clockTime.textContent = now.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  });

  clockDate.textContent = now.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  }).toUpperCase();
}

async function loadBoard() {
  try {
    buses = await fetchAPI('/api/tracking/board');
    renderBoard();
    showUpdatePulse();
  } catch (error) {
    console.error('Failed to load board:', error);
    boardBody.innerHTML = emptyBoardMessage('Could not load departures.');
  }
}

async function loadLatestNotice() {
  const banner = document.getElementById('notice-banner');
  const title = document.getElementById('notice-banner-title');
  const message = document.getElementById('notice-banner-message');

  try {
    const notices = await fetchAPI('/api/notices');

    if (!notices.length) {
      banner.style.display = 'none';
      return;
    }

    title.textContent = notices[0].title;
    message.textContent = notices[0].message;
    banner.style.display = 'block';
  } catch (error) {
    console.error('Failed to load notices:', error);
  }
}

function setupFilterButtons() {
  document.querySelectorAll('.filter-btn').forEach(button => {
    button.addEventListener('click', function () {
      document.querySelectorAll('.filter-btn').forEach(btn => btn.classList.remove('active'));

      button.classList.add('active');
      selectedFilter = button.dataset.filter;
      renderBoard();
    });
  });
}

function setupSearch() {
  searchInput.addEventListener('input', debounce(function () {
    searchText = searchInput.value.trim().toLowerCase();
    renderBoard();
  }, 250));
}

function getVisibleBuses() {
  let filteredBuses = buses;

  if (selectedFilter === 'on-time') {
    filteredBuses = filteredBuses.filter(bus => ['On Time', 'Arriving'].includes(bus.status));
  }

  if (selectedFilter === 'delayed') {
    filteredBuses = filteredBuses.filter(bus => bus.status === 'Delayed');
  }

  if (selectedFilter === 'in-transit') {
    filteredBuses = filteredBuses.filter(bus =>
      ['In Transit', 'Departed', 'Arriving'].includes(bus.status)
    );
  }

  if (searchText) {
    filteredBuses = filteredBuses.filter(bus => busMatchesSearch(bus));
  }

  return filteredBuses;
}

function busMatchesSearch(bus) {
  const stopNames = (bus.stops || []).map(stop => stop.name.toLowerCase()).join(' ');
  const textToSearch = `${bus.busNumber} ${bus.destination} ${stopNames}`.toLowerCase();

  return textToSearch.includes(searchText);
}

function renderBoard() {
  const visibleBuses = getVisibleBuses();

  if (!visibleBuses.length) {
    boardBody.innerHTML = emptyBoardMessage('No departures found');
    return;
  }

  boardBody.innerHTML = visibleBuses.map(bus => createBusRow(bus)).join('');
}

function createBusRow(bus) {
  const isOpen = openBusIds.has(bus._id);
  const canViewMap = isAdmin() || bus.visible;

  return `
    <div class="board-row" data-bus-id="${bus._id}">
      <div class="bus-number">
        ${escapeHtml(getBusDisplayName(bus.busNumber))}
      </div>
      <div class="destination">
        ${createExpandButton(bus, isOpen)}
        ${escapeHtml(bus.destination)}
        ${createDelayText(bus.delayMinutes)}
      </div>
      <div class="departs">${formatTime(bus.departureTime)}</div>
      <div><span class="badge ${getStatusBadgeClass(bus.status)}">${escapeHtml(bus.status)}</span></div>
      <div>${createMapButton(bus, canViewMap)}</div>
    </div>
    ${createStopRows(bus, isOpen)}
  `;
}

function createExpandButton(bus, isOpen) {
  if (!bus.hasMultipleStops) return '';

  return `
    <button class="expand-toggle ${isOpen ? 'expanded' : ''}" onclick="toggleExpand('${bus._id}')" title="Show stops">
      v
    </button>
  `;
}

function createDelayText(delayMinutes) {
  if (!delayMinutes || delayMinutes <= 0) return '';

  return `<span class="delay-text">(+${delayMinutes}m)</span>`;
}

function createMapButton(bus, canViewMap) {
  if (canViewMap) {
    return `<button class="view-map-btn" onclick="viewOnMap('${bus._id}')">View</button>`;
  }

  return `<button class="view-map-btn" disabled title="Not visible yet">View</button>`;
}

function createStopRows(bus, isOpen) {
  if (!bus.hasMultipleStops) return '';

  const rows = bus.stops.map((stop, index) => {
    const finalText = index === bus.stops.length - 1 ? '<span class="final-stop">FINAL</span>' : '';

    return `
      <div class="sub-row">
        <div></div>
        <div class="stop-name">${escapeHtml(stop.name)} ${finalText}</div>
        <div class="stop-time">${formatTime(stop.scheduledTime)}</div>
        <div></div>
        <div></div>
      </div>
    `;
  }).join('');

  return `<div class="sub-rows ${isOpen ? 'expanded' : ''}">${rows}</div>`;
}

function emptyBoardMessage(message) {
  return `
    <div class="board-empty">
      <div class="board-empty-icon">Bus</div>
      <div class="board-empty-text">${escapeHtml(message)}</div>
    </div>
  `;
}

function getBusDisplayName(busNumber) {
  return String(busNumber || '').replace(/^Bus\s*/i, '');
}

function showUpdatePulse() {
  if (!updateDot) return;

  updateDot.classList.add('pulse');

  setTimeout(() => {
    updateDot.classList.remove('pulse');
  }, 600);
}

function toggleExpand(busId) {
  if (openBusIds.has(busId)) {
    openBusIds.delete(busId);
  } else {
    openBusIds.add(busId);
  }

  renderBoard();
}

function viewOnMap(busId) {
  const adminText = isAdmin() ? '&admin=true' : '';
  window.location.href = `/map.html?id=${busId}${adminText}`;
}
