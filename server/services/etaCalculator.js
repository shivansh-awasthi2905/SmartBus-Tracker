/**
 * ETA Calculator
 * 
 * Computes ETA for next stop and final destination
 * based on remaining scheduled times adjusted by delay.
 */

function computeETA(route, currentStopIndex, delayMinutes = 0, now = new Date()) {
  const stops = route.stops;
  if (!stops || stops.length === 0) {
    return { nextStopETA: null, finalETA: null, nextStopName: '', finalStopName: '' };
  }

  const delayMs = delayMinutes * 60 * 1000;

  const nextIndex = Math.min(currentStopIndex + 1, stops.length - 1);
  const nextStop = stops[nextIndex];
  const finalStop = stops[stops.length - 1];

  const nextStopTime = new Date(new Date(nextStop.scheduledTime).getTime() + delayMs);
  const finalStopTime = new Date(new Date(finalStop.scheduledTime).getTime() + delayMs);

  const nowMs = now.getTime();

  const nextStopEtaMs = Math.max(0, nextStopTime.getTime() - nowMs);
  const finalEtaMs = Math.max(0, finalStopTime.getTime() - nowMs);

  return {
    nextStopETA: Math.ceil(nextStopEtaMs / 60000), // minutes
    finalETA: Math.ceil(finalEtaMs / 60000),
    nextStopName: nextStop.name,
    finalStopName: finalStop.name,
    nextStopTime: nextStopTime,
    finalStopTime: finalStopTime
  };
}

module.exports = { computeETA };
