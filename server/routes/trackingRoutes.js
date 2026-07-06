const express = require('express');
const Bus = require('../models/Bus');
const Route = require('../models/Route');
const LiveState = require('../models/LiveState');
const { computePosition } = require('../services/simulator');
const { computeStatus, isVisibleToPublic, getBusColor } = require('../services/statusEngine');
const { computeETA } = require('../services/etaCalculator');

const router = express.Router();

// GET /api/tracking/board — Departure board data (public)
router.get('/board', async (req, res) => {
  try {
    const now = new Date();
    const buses = await Bus.find().populate('routeId').lean();

    const boardData = [];

    for (const bus of buses) {
      const route = bus.routeId;
      if (!route || !route.stops || route.stops.length === 0) continue;

      // Compute simulated position
      const position = computePosition(route, bus.departureTime, bus.delayMinutes, now);

      // Update live state in DB
      const liveState = await LiveState.findOneAndUpdate(
        { busId: bus._id },
        {
          currentLat: position.lat,
          currentLng: position.lng,
          currentStopIndex: position.currentStopIndex,
          progressFraction: position.progressFraction,
          completed: position.completed,
          lastUpdated: now
        },
        { new: true, upsert: true }
      );

      // Compute status
      const status = computeStatus(bus, route, { ...position, currentLat: position.lat, currentLng: position.lng }, now);

      // Check visibility for public
      const visible = isVisibleToPublic(bus, route, now);

      // Compute ETA
      const eta = computeETA(route, position.currentStopIndex, bus.delayMinutes, now);

      // Bus icon color
      const color = getBusColor(status, bus);

      // Determine destination display
      const finalDestination = route.stops[route.stops.length - 1].name;
      const hasMultipleStops = route.stops.length > 1;

      boardData.push({
        _id: bus._id,
        busNumber: bus.busNumber,
        destination: finalDestination,
        departureTime: new Date(new Date(route.stops[0].scheduledTime).getTime() + (bus.delayMinutes || 0) * 60000),
        status,
        color,
        visible,
        gpsEnabled: bus.gpsEnabled,
        delayMinutes: bus.delayMinutes || 0,
        hasMultipleStops,
        stops: route.stops.map((s, i) => ({
          name: s.name,
          scheduledTime: new Date(new Date(s.scheduledTime).getTime() + (bus.delayMinutes || 0) * 60000),
          lat: s.lat,
          lng: s.lng
        })),
        eta,
        routeName: route.routeName
      });
    }

    res.json(boardData);
  } catch (error) {
    console.error('Board error:', error);
    res.status(500).json({ error: 'Failed to fetch board data.' });
  }
});

// GET /api/tracking/bus/:id — Single bus location + route + ETA (public, respects visibility)
router.get('/bus/:id', async (req, res) => {
  try {
    const now = new Date();
    const bus = await Bus.findById(req.params.id).populate('routeId').lean();
    if (!bus) return res.status(404).json({ error: 'Bus not found.' });

    const route = bus.routeId;
    if (!route) return res.status(404).json({ error: 'Route not found.' });

    // Compute position
    const position = computePosition(route, bus.departureTime, bus.delayMinutes, now);

    // Update live state
    await LiveState.findOneAndUpdate(
      { busId: bus._id },
      {
        currentLat: position.lat,
        currentLng: position.lng,
        currentStopIndex: position.currentStopIndex,
        progressFraction: position.progressFraction,
        completed: position.completed,
        lastUpdated: now
      },
      { upsert: true }
    );

    const status = computeStatus(bus, route, { ...position, currentLat: position.lat, currentLng: position.lng }, now);
    const visible = isVisibleToPublic(bus, route, now);
    const eta = computeETA(route, position.currentStopIndex, bus.delayMinutes, now);
    const color = getBusColor(status, bus);

    // If not visible to public, don't send location
    const isAdmin = req.query.admin === 'true';
    
    res.json({
      _id: bus._id,
      busNumber: bus.busNumber,
      status,
      color,
      visible: isAdmin ? true : visible,
      gpsEnabled: bus.gpsEnabled,
      delayMinutes: bus.delayMinutes || 0,
      position: (isAdmin || visible) ? { lat: position.lat, lng: position.lng } : null,
      currentStopIndex: position.currentStopIndex,
      progressFraction: position.progressFraction,
      completed: position.completed,
      route: {
        routeName: route.routeName,
        stops: route.stops
      },
      eta
    });
  } catch (error) {
    console.error('Bus tracking error:', error);
    res.status(500).json({ error: 'Failed to fetch bus tracking data.' });
  }
});

module.exports = router;
