/**
 * Simulator — Position Interpolation Engine
 * 
 * Computes expected bus position based on current time, schedule, and delay.
 * Uses linear interpolation between consecutive stops.
 * Stateless: no background timers, computed on every request.
 */

function haversineDistance(lat1, lng1, lat2, lng2) {
  const R = 6371e3; // metres
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function lerp(a, b, t) {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

/**
 * Compute the simulated position of a bus
 * @param {Object} route - Route document with stops[]
 * @param {Date} departureTime - Bus departure time
 * @param {Number} delayMinutes - Injected delay in minutes
 * @param {Date} now - Current time
 * @returns {{ lat, lng, currentStopIndex, progressFraction, completed }}
 */
function computePosition(route, departureTime, delayMinutes = 0, now = new Date()) {
  const stops = route.stops;
  if (!stops || stops.length === 0) {
    return { lat: 0, lng: 0, currentStopIndex: 0, progressFraction: 0, completed: false };
  }

  const delayMs = delayMinutes * 60 * 1000;

  // Adjust all stop times by the delay
  const adjustedStopTimes = stops.map(stop => {
    return new Date(new Date(stop.scheduledTime).getTime() + delayMs);
  });

  const nowMs = now.getTime();
  const firstStopTime = adjustedStopTimes[0].getTime();
  const lastStopTime = adjustedStopTimes[adjustedStopTimes.length - 1].getTime();

  // Before first stop
  if (nowMs < firstStopTime) {
    return {
      lat: stops[0].lat,
      lng: stops[0].lng,
      currentStopIndex: 0,
      progressFraction: 0,
      completed: false
    };
  }

  // After last stop
  if (nowMs >= lastStopTime) {
    const lastStop = stops[stops.length - 1];
    return {
      lat: lastStop.lat,
      lng: lastStop.lng,
      currentStopIndex: stops.length - 1,
      progressFraction: 1,
      completed: true
    };
  }

  // Find which segment we're in
  for (let i = 0; i < stops.length - 1; i++) {
    const segStart = adjustedStopTimes[i].getTime();
    const segEnd = adjustedStopTimes[i + 1].getTime();

    if (nowMs >= segStart && nowMs < segEnd) {
      const segDuration = segEnd - segStart;
      const elapsed = nowMs - segStart;
      const fraction = segDuration > 0 ? elapsed / segDuration : 0;

      const lat = lerp(stops[i].lat, stops[i + 1].lat, fraction);
      const lng = lerp(stops[i].lng, stops[i + 1].lng, fraction);

      return {
        lat,
        lng,
        currentStopIndex: i,
        progressFraction: fraction,
        completed: false
      };
    }
  }

  // Fallback — at last stop
  const lastStop = stops[stops.length - 1];
  return {
    lat: lastStop.lat,
    lng: lastStop.lng,
    currentStopIndex: stops.length - 1,
    progressFraction: 1,
    completed: true
  };
}

/**
 * Compute the distance from current position to the next stop
 */
function distanceToNextStop(currentLat, currentLng, route, currentStopIndex) {
  const nextIndex = Math.min(currentStopIndex + 1, route.stops.length - 1);
  const nextStop = route.stops[nextIndex];
  return haversineDistance(currentLat, currentLng, nextStop.lat, nextStop.lng);
}

module.exports = { computePosition, distanceToNextStop, haversineDistance };
