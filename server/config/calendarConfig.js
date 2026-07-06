/**
 * Academic Calendar Configuration
 *
 * Holiday periods when extra bus demand is expected.
 * Admin can update these via the API.
 * Stored in-memory for simplicity (persists via MongoDB in production).
 *
 * Each period has:
 *   name        — Holiday name
 *   startDate   — First day of the holiday
 *   endDate     — Last day of the holiday
 *   peakDates   — Specific dates with highest expected demand
 */

const DEFAULT_HOLIDAY_PERIODS = [
  {
    name: 'Diwali Break',
    startDate: '2026-10-18',
    endDate: '2026-10-27',
    peakDates: ['2026-10-18', '2026-10-19', '2026-10-26', '2026-10-27']
  },
  {
    name: 'Winter Break',
    startDate: '2026-12-20',
    endDate: '2027-01-05',
    peakDates: ['2026-12-20', '2026-12-21', '2027-01-04', '2027-01-05']
  },
  {
    name: 'Semester Break (Even)',
    startDate: '2026-05-15',
    endDate: '2026-07-20',
    peakDates: ['2026-05-15', '2026-05-16', '2026-07-19', '2026-07-20']
  },
  {
    name: 'Mid-Semester Break',
    startDate: '2026-03-14',
    endDate: '2026-03-22',
    peakDates: ['2026-03-14', '2026-03-15', '2026-03-21', '2026-03-22']
  }
];

// Bus capacity constants
const BUS_CAPACITY = {
  TOTAL_BUSES: 4,
  SEATS_PER_BUS: 55,
  LUGGAGE_FACTOR: 0.73,
  get EFFECTIVE_CAPACITY_PER_BUS() {
    return Math.floor(this.SEATS_PER_BUS * this.LUGGAGE_FACTOR);
  },
  get MAX_CAPACITY_PER_SLOT() {
    return this.TOTAL_BUSES * this.EFFECTIVE_CAPACITY_PER_BUS;
  }
};

// Standard time slots for normalization
const STANDARD_TIME_SLOTS = [
  '06:00 AM', '07:00 AM', '08:00 AM', '09:00 AM', '10:00 AM', '11:00 AM',
  '12:00 PM', '01:00 PM', '02:00 PM', '03:00 PM', '04:00 PM', '05:00 PM',
  '06:00 PM', '07:00 PM', '08:00 PM'
];

// Route templates for auto-creating buses
const ROUTE_TEMPLATES = {
  'College to City': {
    routeName: 'LNMIIT to Ajmeri Gate (Holiday Extra)',
    stops: [
      { name: 'LNMIIT', lat: 26.9363, lng: 75.9235 },
      { name: 'Raja Park', lat: 26.8906, lng: 75.8285 },
      { name: 'Ajmeri Gate', lat: 26.9184, lng: 75.8188 }
    ]
  },
  'City to College': {
    routeName: 'Ajmeri Gate to LNMIIT (Holiday Extra)',
    stops: [
      { name: 'Ajmeri Gate', lat: 26.9184, lng: 75.8188 },
      { name: 'Raja Park', lat: 26.8906, lng: 75.8285 },
      { name: 'LNMIIT', lat: 26.9363, lng: 75.9235 }
    ]
  }
};

module.exports = {
  DEFAULT_HOLIDAY_PERIODS,
  BUS_CAPACITY,
  STANDARD_TIME_SLOTS,
  ROUTE_TEMPLATES
};
