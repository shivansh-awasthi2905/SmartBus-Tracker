/**
 * Status Engine — Hybrid Status Computation
 * 
 * Priority: Position-based > Timeline > Admin delay overlay
 * 
 * States: Not Yet Started, On Time, Delayed, Departed, In Transit, Arriving, Completed
 */

const { distanceToNextStop } = require('./simulator');

const ARRIVING_THRESHOLD_METERS = 500;

/**
 * Compute the real-time status of a bus
 * @param {Object} bus - Bus document
 * @param {Object} route - Populated route document
 * @param {Object} liveState - LiveState document with current position
 * @param {Date} now - Current time
 * @returns {String} computed status
 */
function computeStatus(bus, route, liveState, now = new Date()) {
  const stops = route.stops;
  if (!stops || stops.length === 0) return 'Not Yet Started';

  const delayMs = (bus.delayMinutes || 0) * 60 * 1000;
  const firstStopTime = new Date(new Date(stops[0].scheduledTime).getTime() + delayMs);
  const lastStopTime = new Date(new Date(stops[stops.length - 1].scheduledTime).getTime() + delayMs);
  const oneHourBefore = new Date(firstStopTime.getTime() - 60 * 60 * 1000);

  const nowMs = now.getTime();

  // 1. Before visibility window
  if (nowMs < oneHourBefore.getTime()) {
    return 'Not Yet Started';
  }

  // 2. Completed — at or past last stop
  if (liveState && liveState.completed) {
    return 'Completed';
  }
  if (nowMs >= lastStopTime.getTime()) {
    return 'Completed';
  }

  // 3. Before departure time (but within 1hr window)
  if (nowMs < firstStopTime.getTime()) {
    if (bus.delayMinutes > 0) {
      return 'Delayed';
    }
    return 'On Time';
  }

  // 4. After departure — check position-based statuses
  if (liveState) {
    const { currentStopIndex, progressFraction, currentLat, currentLng } = liveState;

    // Check if arriving at next stop
    if (currentLat && currentLng) {
      const dist = distanceToNextStop(currentLat, currentLng, route, currentStopIndex);
      if (dist < ARRIVING_THRESHOLD_METERS && currentStopIndex < stops.length - 1) {
        return 'Arriving';
      }
    }

    // Just departed first stop
    if (currentStopIndex === 0 && progressFraction < 0.15) {
      if (bus.delayMinutes > 0) return 'Delayed';
      return 'Departed';
    }

    // In transit
    if (bus.delayMinutes > 0) return 'Delayed';
    return 'In Transit';
  }

  // Fallback
  if (bus.delayMinutes > 0) return 'Delayed';
  return 'Departed';
}

/**
 * Check if a bus is visible to public users
 * Visible ONLY if:
 * - Current time is within 1 hour before first stop
 * - AND GPS is ON
 */
function isVisibleToPublic(bus, route, now = new Date()) {
  if (!bus.gpsEnabled) return false;

  const stops = route.stops;
  if (!stops || stops.length === 0) return false;

  const delayMs = (bus.delayMinutes || 0) * 60 * 1000;
  const firstStopTime = new Date(new Date(stops[0].scheduledTime).getTime() + delayMs);
  const lastStopTime = new Date(new Date(stops[stops.length - 1].scheduledTime).getTime() + delayMs);
  const oneHourBefore = new Date(firstStopTime.getTime() - 60 * 60 * 1000);

  const nowMs = now.getTime();

  return nowMs >= oneHourBefore.getTime() && nowMs <= lastStopTime.getTime();
}

/**
 * Determine bus icon color for map
 * 🔴 Red   → Bus has departed
 * 🟢 Green → Bus arriving & on time
 * 🟡 Yellow→ GPS OFF / Not yet started / Outside visibility window
 */
function getBusColor(status, bus) {
  if (!bus.gpsEnabled) return 'yellow';

  switch (status) {
    case 'Arriving':
      return 'green';
    case 'Departed':
    case 'In Transit':
    case 'Delayed':
      return 'red';
    case 'Completed':
      return 'green';
    case 'Not Yet Started':
    case 'On Time':
    default:
      return 'yellow';
  }
}

module.exports = { computeStatus, isVisibleToPublic, getBusColor };
