const express = require('express');
const Bus = require('../models/Bus');
const Route = require('../models/Route');
const LiveState = require('../models/LiveState');
const authMiddleware = require('../middleware/auth');
const { exec } = require('child_process');
const router = express.Router();

// GET /api/buses — List all buses with populated route + live state
router.get('/', async (req, res) => {
  try {
    const buses = await Bus.find().populate('routeId').lean();
    const busIds = buses.map(b => b._id);
    const liveStates = await LiveState.find({ busId: { $in: busIds } }).lean();

    const liveStateMap = {};
    liveStates.forEach(ls => {
      liveStateMap[ls.busId.toString()] = ls;
    });

    const result = buses.map(bus => ({
      ...bus,
      route: bus.routeId,
      liveState: liveStateMap[bus._id.toString()] || null
    }));

    res.json(result);
  } catch (error) {
    console.error('Get buses error:', error);
    res.status(500).json({ error: 'Failed to fetch buses.' });
  }
});

// POST /api/buses — Create a new bus
router.post('/', authMiddleware, async (req, res) => {
  try {
    const { busNumber, routeId, departureTime, gpsEnabled } = req.body;

    // Verify route exists
    const route = await Route.findById(routeId);
    if (!route) {
      return res.status(400).json({ error: 'Route not found.' });
    }

    const bus = await Bus.create({
      busNumber,
      routeId,
      departureTime: new Date(departureTime),
      gpsEnabled: gpsEnabled !== false
    });

    // Create initial live state
    await LiveState.create({
      busId: bus._id,
      currentLat: route.stops[0].lat,
      currentLng: route.stops[0].lng,
      currentStopIndex: 0,
      progressFraction: 0
    });

    const populated = await Bus.findById(bus._id).populate('routeId');
    res.status(201).json(populated);
  } catch (error) {
    console.error('Create bus error:', error);
    if (error.code === 11000) {
      return res.status(400).json({ error: 'Bus number already exists.' });
    }
    res.status(500).json({ error: 'Failed to create bus.' });
  }
});

// PUT /api/buses/:id — Update bus details
router.put('/:id', authMiddleware, async (req, res) => {
  try {
    const { busNumber, routeId, departureTime, gpsEnabled } = req.body;

    const updateData = {};
    if (busNumber !== undefined) updateData.busNumber = busNumber;
    if (routeId !== undefined) updateData.routeId = routeId;
    if (departureTime !== undefined) updateData.departureTime = new Date(departureTime);
    if (gpsEnabled !== undefined) updateData.gpsEnabled = gpsEnabled;

    const bus = await Bus.findByIdAndUpdate(req.params.id, updateData, { new: true }).populate('routeId');
    if (!bus) return res.status(404).json({ error: 'Bus not found.' });

    res.json(bus);
  } catch (error) {
    console.error('Update bus error:', error);
    res.status(500).json({ error: 'Failed to update bus.' });
  }
});

// DELETE /api/buses/:id — Delete bus
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    const bus = await Bus.findByIdAndDelete(req.params.id);
    if (!bus) return res.status(404).json({ error: 'Bus not found.' });

    await LiveState.findOneAndDelete({ busId: req.params.id });
    res.json({ message: 'Bus deleted successfully.' });
  } catch (error) {
    console.error('Delete bus error:', error);
    res.status(500).json({ error: 'Failed to delete bus.' });
  }
});

// PATCH /api/buses/:id/delay — Inject delay (minutes)
router.patch('/:id/delay', authMiddleware, async (req, res) => {
  try {
    const { delayMinutes } = req.body;
    const bus = await Bus.findByIdAndUpdate(
      req.params.id,
      { delayMinutes: Number(delayMinutes) || 0 },
      { new: true }
    ).populate('routeId');
    if (!bus) return res.status(404).json({ error: 'Bus not found.' });
    res.json(bus);
  } catch (error) {
    console.error('Delay error:', error);
    res.status(500).json({ error: 'Failed to update delay.' });
  }
});

// PATCH /api/buses/:id/gps — Toggle GPS on/off
router.patch('/:id/gps', authMiddleware, async (req, res) => {
  try {
    const bus = await Bus.findById(req.params.id);
    if (!bus) return res.status(404).json({ error: 'Bus not found.' });

    bus.gpsEnabled = !bus.gpsEnabled;
    await bus.save();

    const populated = await Bus.findById(bus._id).populate('routeId');
    res.json(populated);
  } catch (error) {
    console.error('GPS toggle error:', error);
    res.status(500).json({ error: 'Failed to toggle GPS.' });
  }
});

// PATCH /api/buses/:id/move — Manually move bus (set stop index)
router.patch('/:id/move', authMiddleware, async (req, res) => {
  try {
    const { stopIndex } = req.body;
    const bus = await Bus.findById(req.params.id).populate('routeId');
    if (!bus) return res.status(404).json({ error: 'Bus not found.' });

    const route = bus.routeId;
    const idx = Math.max(0, Math.min(Number(stopIndex), route.stops.length - 1));
    const stop = route.stops[idx];

    const liveState = await LiveState.findOneAndUpdate(
      { busId: bus._id },
      {
        currentLat: stop.lat,
        currentLng: stop.lng,
        currentStopIndex: idx,
        progressFraction: idx === route.stops.length - 1 ? 1 : 0,
        manualOverride: true,
        lastUpdated: new Date()
      },
      { new: true, upsert: true }
    );

    res.json({ bus, liveState });
  } catch (error) {
    console.error('Move bus error:', error);
    res.status(500).json({ error: 'Failed to move bus.' });
  }
});

// POST /api/buses/seed — Run seed script to recreate DB from website
router.post('/seed', authMiddleware, async (req, res) => {
  exec('npm run seed', { cwd: process.cwd() }, (error, stdout, stderr) => {
    if (error) {
      console.error('Seed execution error:', error);
      return res.status(500).json({ error: 'Failed to run seed script.', details: error.message });
    }
    res.json({ message: 'Database successfully seeded from the LNMIIT website!' });
  });
});

// POST /api/buses/reset — Reset all simulations AND reschedule (FAST for demo)
router.post('/reset', authMiddleware, async (req, res) => {
  try {
    const now = new Date();
    const min = (m) => new Date(now.getTime() + m * 60000);

    // FAST demo offsets — entire journey completes in ~5 minutes
    const scheduleOffsets = [
      [0.5, 1.5, 3, 5],     // Route A (4 stops, 5 min total)
      [1, 2.5, 4],           // Route B (3 stops, 4 min total)
      [-1, 1, 2.5, 4],       // Route C (4 stops, already in transit)
      [2, 3.5]               // Route D (2 stops, 3.5 min total)
    ];

    const buses = await Bus.find().populate('routeId');

    for (let i = 0; i < buses.length; i++) {
      const bus = buses[i];
      const route = bus.routeId;
      if (!route || !route.stops) continue;
      const offsets = scheduleOffsets[i % scheduleOffsets.length];

      // Reschedule stop times relative to now
      const updatedStops = route.stops.map((stop, idx) => ({
        name: stop.name,
        lat: stop.lat,
        lng: stop.lng,
        scheduledTime: min(offsets[Math.min(idx, offsets.length - 1)])
      }));

      await Route.findByIdAndUpdate(route._id, { stops: updatedStops });

      // Reset bus departure time
      bus.departureTime = min(offsets[0]);
      bus.delayMinutes = 0;
      bus.gpsEnabled = true;
      bus.status = 'Not Yet Started';
      await bus.save();

      // Reset live state to first stop
      await LiveState.findOneAndUpdate(
        { busId: bus._id },
        {
          currentLat: route.stops[0].lat,
          currentLng: route.stops[0].lng,
          currentStopIndex: 0,
          progressFraction: 0,
          manualOverride: false,
          lastUpdated: now
        },
        { upsert: true }
      );
    }

    res.json({ message: 'All simulations reset — fast demo mode (5 min journeys).' });
  } catch (error) {
    console.error('Reset error:', error);
    res.status(500).json({ error: 'Failed to reset simulations.' });
  }
});

// ==============================
// ROUTE MANAGEMENT (CRUD)
// ==============================

// GET /api/buses/routes — List all routes (for dropdowns)
router.get('/routes', async (req, res) => {
  try {
    const routes = await Route.find().lean();
    res.json(routes);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch routes.' });
  }
});

// POST /api/buses/routes — Create a new route
router.post('/routes', authMiddleware, async (req, res) => {
  try {
    const { routeName, stops } = req.body;
    if (!routeName || !stops || stops.length < 2) {
      return res.status(400).json({ error: 'Route needs a name and at least 2 stops.' });
    }
    const route = await Route.create({ routeName, stops });
    res.status(201).json(route);
  } catch (error) {
    console.error('Create route error:', error);
    if (error.code === 11000) {
      return res.status(400).json({ error: 'Route name already exists.' });
    }
    res.status(500).json({ error: 'Failed to create route.' });
  }
});

// PUT /api/buses/routes/:id — Update a route (name + stops)
router.put('/routes/:id', authMiddleware, async (req, res) => {
  try {
    const { routeName, stops } = req.body;
    const updateData = {};
    if (routeName) updateData.routeName = routeName;
    if (stops && stops.length >= 2) updateData.stops = stops;

    const route = await Route.findByIdAndUpdate(req.params.id, updateData, { new: true });
    if (!route) return res.status(404).json({ error: 'Route not found.' });
    res.json(route);
  } catch (error) {
    console.error('Update route error:', error);
    res.status(500).json({ error: 'Failed to update route.' });
  }
});

// DELETE /api/buses/routes/:id — Delete a route (fails if buses use it)
router.delete('/routes/:id', authMiddleware, async (req, res) => {
  try {
    const busesUsingRoute = await Bus.countDocuments({ routeId: req.params.id });
    if (busesUsingRoute > 0) {
      return res.status(400).json({ error: `Cannot delete: ${busesUsingRoute} bus(es) still use this route.` });
    }
    const route = await Route.findByIdAndDelete(req.params.id);
    if (!route) return res.status(404).json({ error: 'Route not found.' });
    res.json({ message: 'Route deleted.' });
  } catch (error) {
    console.error('Delete route error:', error);
    res.status(500).json({ error: 'Failed to delete route.' });
  }
});

module.exports = router;
