/*
 * Live map page.
 * If a bus id is present in the URL, we show its route and current location.
 * If no id is present, we show a simple bus picker.
 */

const pageParams = new URLSearchParams(window.location.search);
const selectedBusId = pageParams.get('id');
const adminMapMode = pageParams.get('admin') === 'true' || isAdmin();

if (selectedBusId) {
  startMapPage();
} else {
  showBusPicker();
}

async function showBusPicker() {
  const mapWrapper = document.querySelector('.map-wrapper');
  mapWrapper.style.display = 'none';

  const picker = document.createElement('div');
  picker.className = 'bus-picker-page';
  picker.innerHTML = `
    <div class="bus-picker-inner">
      <div class="bus-picker-label">SELECT A BUS TO TRACK</div>
      <h1 class="bus-picker-title">Live Map</h1>
      <div class="bus-picker-subtitle">Choose a bus from the board to view its location</div>
      <div id="picker-list" class="picker-list">
        <div class="board-loading">
          <div class="spinner"></div>
          <span class="board-loading-text">Loading buses...</span>
        </div>
      </div>
      <a href="/index.html" class="btn" style="margin-top:28px;">Back to Board</a>
    </div>
  `;

  document.body.appendChild(picker);
  await loadPickerBuses();
}

async function loadPickerBuses() {
  const pickerList = document.getElementById('picker-list');

  try {
    const buses = await fetchAPI('/api/tracking/board');

    if (!buses.length) {
      pickerList.innerHTML = '<div class="picker-message">No buses found.</div>';
      return;
    }

    pickerList.innerHTML = buses.map(bus => createPickerCard(bus)).join('');
  } catch (error) {
    pickerList.innerHTML = `<div class="picker-message error">Could not load buses. ${escapeHtml(error.message)}</div>`;
  }
}

function createPickerCard(bus) {
  const canOpenMap = isAdmin() || bus.visible;
  const adminText = isAdmin() ? '&admin=true' : '';
  const disabledClass = canOpenMap ? '' : 'picker-disabled';
  const disabledClick = canOpenMap ? '' : 'onclick="return false;" title="Bus not visible yet"';

  return `
    <a href="/map.html?id=${bus._id}${adminText}" class="picker-bus-card ${disabledClass}" ${disabledClick}>
      <div class="picker-bus-left">
        <div class="picker-bus-num">${escapeHtml(bus.busNumber)}</div>
        <div class="picker-bus-dest">${escapeHtml(bus.destination)}</div>
      </div>
      <div class="picker-bus-right">
        <span class="badge ${getStatusBadgeClass(bus.status)}">${escapeHtml(bus.status)}</span>
      </div>
    </a>
  `;
}

function startMapPage() {
  const map = createMap();
  const icons = createMapIcons();

  let busMarker = null;
  let routeLine = null;
  let stopMarkers = [];
  let routeDrawn = false;


  loadBusLocation();
  setInterval(loadBusLocation, 5000);

  async function loadBusLocation() {
    try {
      const adminQuery = adminMapMode ? '?admin=true' : '';
      const bus = await fetchAPI(`/api/tracking/bus/${selectedBusId}${adminQuery}`);

      updateInfoPanel(bus);
      updateHiddenLocationMessage(bus);

      if (!bus.visible && !adminMapMode) {
        return;
      }

      if (!routeDrawn && bus.route && bus.route.stops) {
        drawRoute(bus.route.stops);
        routeDrawn = true;
      }

      if (bus.position) {
        updateBusMarker(bus);
      }
    } catch (error) {
      console.error('Failed to load bus location:', error);
    }
  }

  function createMap() {
    const mapObject = L.map('map').setView([26.9363, 75.9235], 12);

    L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap &copy; CARTO',
      maxZoom: 19
    }).addTo(mapObject);

    return mapObject;
  }

  function createMapIcons() {
    return {
      red: createBusIcon('red'),
      green: createBusIcon('green'),
      yellow: createBusIcon('yellow')
    };
  }

  function createBusIcon(color) {
    return L.icon({
      iconUrl: `/assets/bus-${color}.svg`,
      iconSize: [36, 36],
      iconAnchor: [18, 18],
      popupAnchor: [0, -20]
    });
  }

  function drawRoute(stops) {
    if (routeLine) {
      map.removeLayer(routeLine);
    }

    stopMarkers.forEach(marker => map.removeLayer(marker));
    stopMarkers = [];

    const routePoints = stops.map(stop => [stop.lat, stop.lng]);

    routeLine = L.polyline(routePoints, {
      color: '#f5a623',
      weight: 4,
      opacity: 0.8,
      dashArray: '8, 10'
    }).addTo(map);

    stops.forEach(stop => {
      const marker = L.marker([stop.lat, stop.lng], { icon: createStopIcon() })
        .addTo(map)
        .bindPopup(`
          <div class="popup-title">${escapeHtml(stop.name)}</div>
          <div>Scheduled: ${formatTime(stop.scheduledTime)}</div>
        `);

      stopMarkers.push(marker);
    });

    map.fitBounds(routeLine.getBounds().pad(0.15));
  }

  function createStopIcon() {
    return L.divIcon({
      className: 'stop-marker',
      html: '<div class="stop-marker-dot"></div>',
      iconSize: [12, 12],
      iconAnchor: [6, 6]
    });
  }

  function updateBusMarker(bus) {
    const position = [bus.position.lat, bus.position.lng];
    const icon = icons[bus.color] || icons.yellow;

    if (!busMarker) {
      busMarker = L.marker(position, { icon }).addTo(map);
    } else {
      busMarker.setLatLng(position);
      busMarker.setIcon(icon);
    }

    busMarker.bindPopup(`
      <div class="popup-title">${escapeHtml(bus.busNumber)}</div>
      <div>Status: ${escapeHtml(bus.status)}</div>
      <div>Next: ${escapeHtml(bus.eta.nextStopName || '--')}</div>
    `);

    map.panTo(position);
  }
}

function updateHiddenLocationMessage(bus) {
  const overlay = document.getElementById('not-visible-overlay');

  if (!bus.visible && !adminMapMode) {
    overlay.style.display = 'flex';
  } else {
    overlay.style.display = 'none';
  }
}

function updateInfoPanel(bus) {
  document.getElementById('panel-bus-number').textContent = bus.busNumber;

  document.getElementById('panel-status').innerHTML = `
    <span class="badge ${getStatusBadgeClass(bus.status)}">${escapeHtml(bus.status)}</span>
  `;

  document.getElementById('panel-next-stop').textContent = bus.eta.nextStopName || '--';
  document.getElementById('panel-next-eta').textContent = `ETA: ${formatETA(bus.eta.nextStopETA)}`;
  document.getElementById('panel-final-stop').textContent = bus.eta.finalStopName || '--';
  document.getElementById('panel-final-eta').textContent = `ETA: ${formatETA(bus.eta.finalETA)}`;
  renderStopList(bus);
}

function renderStopList(bus) {
  const list = document.getElementById('panel-stops');

  if (!bus.route || !bus.route.stops) {
    list.innerHTML = '';
    return;
  }

  list.innerHTML = bus.route.stops.map((stop, index) => {
    let dotClass = '';

    if (index < bus.currentStopIndex) {
      dotClass = 'completed';
    }

    if (index === bus.currentStopIndex) {
      dotClass = 'active';
    }

    return `
      <li class="route-stop">
        <div class="stop-dot ${dotClass}"></div>
        <div class="stop-info">
          <div class="stop-name-text">${escapeHtml(stop.name)}</div>
          <div class="stop-time-text">${formatTime(stop.scheduledTime)}</div>
        </div>
      </li>
    `;
  }).join('');
}
