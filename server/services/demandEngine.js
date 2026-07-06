/**
 * Demand Engine — Core Processing Logic
 *
 * Handles:
 * - CSV parsing and validation
 * - Demand aggregation by date + time + direction
 * - Comparison against existing bus capacity
 * - Alert generation for oversubscribed slots
 * - Auto-creation of extra buses
 */

const TravelDemand = require('../models/TravelDemand');
const DemandAlert = require('../models/DemandAlert');
const Bus = require('../models/Bus');
const Route = require('../models/Route');
const LiveState = require('../models/LiveState');
const { BUS_CAPACITY, STANDARD_TIME_SLOTS, ROUTE_TEMPLATES } = require('../config/calendarConfig');

// ─── CSV Parsing ───────────────────────────────────────────────

function parseCSV(csvText) {
  const lines = csvText.trim().split(/\r?\n/);
  if (lines.length < 2) {
    return { rows: [], errors: ['CSV must have a header row and at least one data row.'] };
  }

  const header = lines[0].split(',').map(h => h.trim().toLowerCase());
  const emailIdx = header.findIndex(h => h.includes('email'));
  const dateIdx = header.findIndex(h => h.includes('date') && !h.includes('arrival') && !h.includes('time'));
  const departDateIdx = header.findIndex(h => h.includes('departure') || h.includes('depart'));
  const timeIdx = header.findIndex(h => h.includes('time'));
  const directionIdx = header.findIndex(h => h.includes('direction'));

  // Try to find the best date column
  const bestDateIdx = departDateIdx !== -1 ? departDateIdx : dateIdx;

  if (emailIdx === -1) return { rows: [], errors: ['CSV must have an "email" column.'] };
  if (bestDateIdx === -1) return { rows: [], errors: ['CSV must have a "date" or "departure date" column.'] };
  if (timeIdx === -1) return { rows: [], errors: ['CSV must have a "time" column.'] };
  if (directionIdx === -1) return { rows: [], errors: ['CSV must have a "direction" column.'] };

  const rows = [];
  const errors = [];

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    const cells = parseCSVLine(line);
    const email = (cells[emailIdx] || '').trim().toLowerCase();
    const dateStr = (cells[bestDateIdx] || '').trim();
    const timeStr = (cells[timeIdx] || '').trim();
    const directionStr = (cells[directionIdx] || '').trim();

    // Validate email
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.push(`Row ${i + 1}: Invalid email "${email}"`);
      continue;
    }

    // Validate and parse date
    const date = parseFlexibleDate(dateStr);
    if (!date) {
      errors.push(`Row ${i + 1}: Invalid date "${dateStr}"`);
      continue;
    }

    // Reject past dates
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (date < today) {
      errors.push(`Row ${i + 1}: Date "${dateStr}" is in the past`);
      continue;
    }

    // Normalize time slot
    const timeSlot = normalizeTimeSlot(timeStr);
    if (!timeSlot) {
      errors.push(`Row ${i + 1}: Invalid time "${timeStr}"`);
      continue;
    }

    // Normalize direction
    const direction = normalizeDirection(directionStr);
    if (!direction) {
      errors.push(`Row ${i + 1}: Invalid direction "${directionStr}". Use "College to City" or "City to College".`);
      continue;
    }

    rows.push({ email, date, timeSlot, direction });
  }

  return { rows, errors };
}

/**
 * Parse a CSV line handling quoted fields
 */
function parseCSVLine(line) {
  const cells = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  cells.push(current.trim());
  return cells;
}

/**
 * Parse various date formats
 */
function parseFlexibleDate(str) {
  if (!str) return null;

  // Try ISO format: 2026-05-23
  let d = new Date(str);
  if (!isNaN(d.getTime())) {
    d.setHours(0, 0, 0, 0);
    return d;
  }

  // Try DD/MM/YYYY or DD-MM-YYYY
  const parts = str.split(/[\/\-\.]/);
  if (parts.length === 3) {
    const day = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1;
    const year = parseInt(parts[2], 10);
    const fullYear = year < 100 ? 2000 + year : year;
    d = new Date(fullYear, month, day);
    if (!isNaN(d.getTime())) {
      return d;
    }
  }

  return null;
}

/**
 * Normalize a time string to the nearest standard slot
 */
function normalizeTimeSlot(timeStr) {
  if (!timeStr) return null;

  // Direct match
  const upper = timeStr.toUpperCase().trim();
  const directMatch = STANDARD_TIME_SLOTS.find(slot => slot.toUpperCase() === upper);
  if (directMatch) return directMatch;

  // Parse hour and AM/PM
  const match = upper.match(/(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?/i);
  if (!match) return null;

  let hour = parseInt(match[1], 10);
  const ampm = match[3] ? match[3].toUpperCase() : (hour >= 6 && hour <= 11 ? 'AM' : 'PM');

  if (ampm === 'PM' && hour < 12) hour += 12;
  if (ampm === 'AM' && hour === 12) hour = 0;

  // Find nearest standard slot
  const slotHour = Math.max(6, Math.min(20, hour));
  const displayHour = slotHour > 12 ? slotHour - 12 : (slotHour === 0 ? 12 : slotHour);
  const displayAmPm = slotHour >= 12 ? 'PM' : 'AM';
  const formatted = `${String(displayHour).padStart(2, '0')}:00 ${displayAmPm}`;

  return STANDARD_TIME_SLOTS.includes(formatted) ? formatted : STANDARD_TIME_SLOTS[0];
}

/**
 * Normalize direction string to one of the two canonical forms
 */
function normalizeDirection(dirStr) {
  if (!dirStr) return null;

  const lower = dirStr.toLowerCase().trim();

  // Canonical passenger demand directions
  if (lower === 'college to city') {
    return 'College to City';
  }

  if (lower === 'city to college') {
    return 'City to College';
  }

  // Alternative descriptions
  if (
    lower.includes('to city') ||
    lower.includes('outbound') ||
    lower.includes('going home')
  ) {
    return 'College to City';
  }

  if (
    lower.includes('to college') ||
    lower.includes('inbound') ||
    lower.includes('returning')
  ) {
    return 'City to College';
  }

  // Explicit route descriptions involving LNMIIT
  const routeParts = lower.split(/\s+to\s+/);

  if (routeParts.length === 2) {
    const origin = routeParts[0].trim();
    const destination = routeParts[1].trim();

    const isCityLocation = (location) =>
      location.includes('raja') ||
      location.includes('ajmeri') ||
      location.includes('jaipur');

    if (
      origin.includes('lnmiit') &&
      isCityLocation(destination)
    ) {
      return 'College to City';
    }

    if (
      isCityLocation(origin) &&
      destination.includes('lnmiit')
    ) {
      return 'City to College';
    }
  }

  return null;
}


// ─── Demand Aggregation ─────────────────────────────────────────

/**
 * Aggregate all travel demands and compare against existing capacity.
 * Returns generated alerts.
 */
async function analyzeDemand() {
  // Step 1: Aggregate demands by date + timeSlot + direction
  const aggregated = await TravelDemand.aggregate([
    {
      $group: {
        _id: {
          date: { $dateToString: { format: '%Y-%m-%d', date: '$date' } },
          timeSlot: '$timeSlot',
          direction: '$direction'
        },
        totalDemand: { $sum: 1 },
        emails: { $addToSet: '$email' }
      }
    },
    {
      $project: {
        _id: 0,
        date: '$_id.date',
        timeSlot: '$_id.timeSlot',
        direction: '$_id.direction',
        totalDemand: { $size: '$emails' }
      }
    },
    { $sort: { date: 1, timeSlot: 1 } }
  ]);

  // Step 2: For each slot, check existing capacity
  const alerts = [];

  for (const slot of aggregated) {
    const slotDate = new Date(slot.date);
    const existingBuses = await countExistingBuses(slot.timeSlot, slot.direction, slotDate);
    const existingCapacity = existingBuses * BUS_CAPACITY.EFFECTIVE_CAPACITY_PER_BUS;

    if (slot.totalDemand > existingCapacity) {
      const extraStudents = slot.totalDemand - existingCapacity;
      const extraBusesNeeded = Math.ceil(extraStudents / BUS_CAPACITY.EFFECTIVE_CAPACITY_PER_BUS);

      // Upsert alert (don't duplicate for same slot)
      const alert = await DemandAlert.findOneAndUpdate(
        {
          date: slotDate,
          timeSlot: slot.timeSlot,
          direction: slot.direction
        },
        {
          totalDemand: slot.totalDemand,
          existingCapacity,
          extraStudents,
          extraBusesNeeded,
          status: 'pending',
          createdAt: new Date()
        },
        { upsert: true, new: true }
      );

      alerts.push(alert);
    }
  }

  return {
    totalSlots: aggregated.length,
    oversubscribedSlots: alerts.length,
    alerts
  };
}

/**
 * Count existing buses matching a given time slot and direction
 */
async function countExistingBuses(timeSlot, direction, date) {
  // Parse time slot to get hour
  const match = timeSlot.match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
  if (!match) return 0;

  let hour = parseInt(match[1], 10);
  const ampm = match[3].toUpperCase();
  if (ampm === 'PM' && hour < 12) hour += 12;
  if (ampm === 'AM' && hour === 12) hour = 0;

  // Determine route direction
  const isToCity = direction === 'College to City';
  const fromStop = isToCity ? 'LNMIIT' : 'Ajmeri Gate';

  // Find routes that start from the correct location
  const routes = await Route.find({
    'stops.0.name': { $regex: new RegExp(fromStop, 'i') }
  }).lean();

  if (routes.length === 0) return 0;

  const routeIds = routes.map(r => r._id);

  // Count buses on these routes with departure time within ±1 hour of the requested slot
  const targetDate = new Date(date);
  targetDate.setHours(hour, 0, 0, 0);
  const windowStart = new Date(targetDate.getTime() - 60 * 60 * 1000);
  const windowEnd = new Date(targetDate.getTime() + 60 * 60 * 1000);

  const busCount = await Bus.countDocuments({
    routeId: { $in: routeIds },
    departureTime: { $gte: windowStart, $lte: windowEnd }
  });

  return busCount;
}


// ─── Bus Creation ───────────────────────────────────────────────

/**
 * Create a new bus from a demand alert.
 * Auto-creates the route, bus, and live state entries.
 */
async function createBusFromAlert(alertId) {
  const alert = await DemandAlert.findById(alertId);
  if (!alert) throw new Error('Alert not found.');
  if (alert.status === 'resolved') throw new Error('Alert already resolved.');

  const template = ROUTE_TEMPLATES[alert.direction];
  if (!template) throw new Error('Unknown direction.');

  // Parse time slot for scheduling
  const match = alert.timeSlot.match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
  if (!match) throw new Error('Invalid time slot.');

  let hour = parseInt(match[1], 10);
  const ampm = match[3].toUpperCase();
  if (ampm === 'PM' && hour < 12) hour += 12;
  if (ampm === 'AM' && hour === 12) hour = 0;

  const departureDate = new Date(alert.date);
  departureDate.setHours(hour, 0, 0, 0);

  // Create stops with scheduled times (50 min journey)
  const totalDuration = 50 * 60 * 1000; // 50 minutes
  const stopCount = template.stops.length;
  const stops = template.stops.map((stop, idx) => ({
    name: stop.name,
    lat: stop.lat,
    lng: stop.lng,
    scheduledTime: new Date(departureDate.getTime() + (idx / (stopCount - 1)) * totalDuration)
  }));

  // Create unique route name
  const dateStr = alert.date.toISOString().split('T')[0];
  const routeName = `${template.routeName} — ${dateStr} ${alert.timeSlot}`;

  // Check if route already exists
  let route = await Route.findOne({ routeName });
  if (!route) {
    route = await Route.create({ routeName, stops });
  }

  // Generate bus number
  const existingCount = await Bus.countDocuments({});
  const busNumber = `Extra-${existingCount + 1} (${alert.timeSlot} ${dateStr})`;

  // Create bus
  const bus = await Bus.create({
    busNumber,
    routeId: route._id,
    departureTime: departureDate,
    gpsEnabled: true
  });

  // Create initial live state
  await LiveState.create({
    busId: bus._id,
    currentLat: stops[0].lat,
    currentLng: stops[0].lng,
    currentStopIndex: 0,
    progressFraction: 0
  });

  // Mark alert as resolved
  alert.status = 'resolved';
  alert.resolvedAt = new Date();
  await alert.save();

  return { bus, route, alert };
}


// ─── Data Ingestion ─────────────────────────────────────────────

/**
 * Process parsed rows and insert into the database.
 * Uses upsert to handle duplicates gracefully.
 */
async function ingestDemandData(rows, batchId) {
  const results = { inserted: 0, updated: 0, errors: [] };

  for (const row of rows) {
    try {
      const result = await TravelDemand.findOneAndUpdate(
        { email: row.email, date: row.date, direction: row.direction },
        {
          email: row.email,
          date: row.date,
          timeSlot: row.timeSlot,
          direction: row.direction,
          submittedAt: new Date(),
          batchId
        },
        { upsert: true, new: true, rawResult: true }
      );

      if (result.lastErrorObject && result.lastErrorObject.updatedExisting) {
        results.updated++;
      } else {
        results.inserted++;
      }
    } catch (error) {
      if (error.code === 11000) {
        results.updated++;
      } else {
        results.errors.push(`Failed to insert ${row.email}: ${error.message}`);
      }
    }
  }

  return results;
}


module.exports = {
  parseCSV,
  normalizeTimeSlot,
  normalizeDirection,
  analyzeDemand,
  createBusFromAlert,
  ingestDemandData,
  countExistingBuses
};
