const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/auth');
const TravelDemand = require('../models/TravelDemand');
const DemandAlert = require('../models/DemandAlert');
const { DEFAULT_HOLIDAY_PERIODS } = require('../config/calendarConfig');
const {
  parseCSV,
  analyzeDemand,
  createBusFromAlert,
  ingestDemandData
} = require('../services/demandEngine');

// ──────────────────────────────────────────
// CSV Upload & Data Ingestion
// ──────────────────────────────────────────

// POST /api/demand/upload — Upload CSV of student travel demands
router.post('/upload', authMiddleware, async (req, res) => {
  try {
    const { csvData } = req.body;
    if (!csvData || typeof csvData !== 'string') {
      return res.status(400).json({ error: 'CSV data is required as a string in the "csvData" field.' });
    }

    // Parse CSV
    const { rows, errors: parseErrors } = parseCSV(csvData);

    if (rows.length === 0) {
      return res.status(400).json({
        error: 'No valid rows found in CSV.',
        parseErrors
      });
    }

    // Generate batch ID
    const batchId = `batch-${Date.now()}`;

    // Ingest data
    const result = await ingestDemandData(rows, batchId);

    res.json({
      message: 'CSV processed successfully.',
      batchId,
      totalRows: rows.length,
      inserted: result.inserted,
      updated: result.updated,
      parseErrors,
      insertErrors: result.errors
    });
  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({ error: 'Failed to process CSV upload.' });
  }
});

// ──────────────────────────────────────────
// View Demand Responses
// ──────────────────────────────────────────

// GET /api/demand/responses — View all travel demand entries
router.get('/responses', authMiddleware, async (req, res) => {
  try {
    const demands = await TravelDemand.find()
      .sort({ date: 1, timeSlot: 1 })
      .lean();
    res.json(demands);
  } catch (error) {
    console.error('Responses error:', error);
    res.status(500).json({ error: 'Failed to fetch demand responses.' });
  }
});

// GET /api/demand/summary — Aggregated view
router.get('/summary', authMiddleware, async (req, res) => {
  try {
    const summary = await TravelDemand.aggregate([
      {
        $group: {
          _id: {
            date: { $dateToString: { format: '%Y-%m-%d', date: '$date' } },
            timeSlot: '$timeSlot',
            direction: '$direction'
          },
          count: { $sum: 1 }
        }
      },
      {
        $project: {
          _id: 0,
          date: '$_id.date',
          timeSlot: '$_id.timeSlot',
          direction: '$_id.direction',
          count: 1
        }
      },
      { $sort: { date: 1, timeSlot: 1 } }
    ]);

    const totalResponses = await TravelDemand.countDocuments();
    res.json({ totalResponses, slots: summary });
  } catch (error) {
    console.error('Summary error:', error);
    res.status(500).json({ error: 'Failed to fetch demand summary.' });
  }
});

// ──────────────────────────────────────────
// Demand Analysis
// ──────────────────────────────────────────

// POST /api/demand/analyze — Run demand aggregation and generate alerts
router.post('/analyze', authMiddleware, async (req, res) => {
  try {
    const result = await analyzeDemand();
    res.json({
      message: 'Demand analysis complete.',
      ...result
    });
  } catch (error) {
    console.error('Analyze error:', error);
    res.status(500).json({ error: 'Failed to analyze demand.' });
  }
});

// ──────────────────────────────────────────
// Alerts
// ──────────────────────────────────────────

// GET /api/demand/alerts — Get all demand alerts
router.get('/alerts', authMiddleware, async (req, res) => {
  try {
    const statusFilter = req.query.status || 'pending';
    const filter = statusFilter === 'all' ? {} : { status: statusFilter };
    const alerts = await DemandAlert.find(filter).sort({ date: 1, timeSlot: 1 }).lean();
    res.json(alerts);
  } catch (error) {
    console.error('Alerts error:', error);
    res.status(500).json({ error: 'Failed to fetch demand alerts.' });
  }
});

// POST /api/demand/alerts/:id/add-bus — Create extra bus from alert
router.post('/alerts/:id/add-bus', authMiddleware, async (req, res) => {
  try {
    const result = await createBusFromAlert(req.params.id);
    res.json({
      message: 'Extra bus created successfully.',
      bus: result.bus,
      route: result.route,
      alert: result.alert
    });
  } catch (error) {
    console.error('Add bus error:', error);
    res.status(400).json({ error: error.message || 'Failed to create bus from alert.' });
  }
});

// POST /api/demand/alerts/:id/dismiss — Dismiss alert without action
router.post('/alerts/:id/dismiss', authMiddleware, async (req, res) => {
  try {
    const alert = await DemandAlert.findById(req.params.id);
    if (!alert) return res.status(404).json({ error: 'Alert not found.' });
    if (alert.status !== 'pending') {
      return res.status(400).json({ error: 'Alert is not pending.' });
    }

    alert.status = 'dismissed';
    alert.resolvedAt = new Date();
    await alert.save();

    res.json({ message: 'Alert dismissed.', alert });
  } catch (error) {
    console.error('Dismiss error:', error);
    res.status(500).json({ error: 'Failed to dismiss alert.' });
  }
});

// ──────────────────────────────────────────
// Academic Calendar
// ──────────────────────────────────────────

// GET /api/demand/calendar — Get configured holiday periods
router.get('/calendar', authMiddleware, async (req, res) => {
  res.json(DEFAULT_HOLIDAY_PERIODS);
});

// ──────────────────────────────────────────
// Clear Demand Data (admin utility)
// ──────────────────────────────────────────

// DELETE /api/demand/clear — Clear all demand data and alerts
router.delete('/clear', authMiddleware, async (req, res) => {
  try {
    await TravelDemand.deleteMany({});
    await DemandAlert.deleteMany({});
    res.json({ message: 'All demand data and alerts cleared.' });
  } catch (error) {
    console.error('Clear error:', error);
    res.status(500).json({ error: 'Failed to clear demand data.' });
  }
});

module.exports = router;
