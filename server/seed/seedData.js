require('dotenv').config();
const mongoose = require('mongoose');
const Admin = require('../models/Admin');
const Route = require('../models/Route');
const Bus = require('../models/Bus');
const LiveState = require('../models/LiveState');
const { getPredefinedEmailsFromEnv, syncPredefinedRecipients } = require('../services/recipientService');
const cheerio = require('cheerio');

// Helper to convert "06:00 AM" to today's Date object
function getTodayAt(timeStr) {
  const now = new Date();
  const match = timeStr.match(/(\d+):(\d+)\s*(AM|PM)/i);
  if (!match) return now;
  let hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  const ampm = match[3].toUpperCase();

  if (ampm === 'PM' && hours < 12) hours += 12;
  if (ampm === 'AM' && hours === 12) hours = 0;

  now.setHours(hours, minutes, 0, 0);
  return now;
}

const coords = {
  'LNMIIT': { lat: 26.9363, lng: 75.9235 },
  'Raja Park': { lat: 26.8906, lng: 75.8285 },
  'Ajmeri Gate': { lat: 26.9184, lng: 75.8188 }
};

function createStop(name, scheduledTime) {
  return {
    name,
    lat: coords[name].lat,
    lng: coords[name].lng,
    scheduledTime
  };
}

function getRouteStops(from, to, departureTime, arrivalTime) {
  const isAjmeriLnmiitRoute =
    (from === 'Ajmeri Gate' && to === 'LNMIIT') ||
    (from === 'LNMIIT' && to === 'Ajmeri Gate');

  if (!isAjmeriLnmiitRoute) {
    return [
      createStop(from, departureTime),
      createStop(to, arrivalTime)
    ];
  }

  const rajaParkTime = new Date((departureTime.getTime() + arrivalTime.getTime()) / 2);

  return [
    createStop(from, departureTime),
    createStop('Raja Park', rajaParkTime),
    createStop(to, arrivalTime)
  ];
}

async function scrapeTimetable() {
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
  const url = 'https://lnmiit.ac.in/transportation/';
  console.log('🌐 Fetching timetable from:', url);
  const response = await fetch(url);
  const html = await response.text();
  const $ = cheerio.load(html);
  
  const tables = $('table');
  const timetable = [];
  
  const today = new Date().getDay();
  const isWeekend = today === 0 || today === 6;
  const tableIndex = isWeekend ? 1 : 0;
  
  const table = tables.eq(tableIndex);
  
  table.find('tr').each((i, row) => {
    if (i === 0) return; // Skip header
    const cells = $(row).find('td');
    if (cells.length >= 4) {
      const busNo = $(cells[0]).text().trim();
      const from = $(cells[1]).text().trim();
      const to = $(cells[2]).text().trim();
      let time = $(cells[3]).text().trim().replace('.', ':');
      time = time.replace(/Noon/i, 'PM');
      
      if (!isWeekend && cells.length >= 5) {
         const days = $(cells[4]).text().trim();
         const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
         const todayName = dayNames[today];
         if (days === 'Monday' && today !== 1) return;
         if (days === 'Friday' && today !== 5) return;
      }
      
      timetable.push({ busNo, from, to, time });
    }
  });
  
  return timetable;
}

async function seed() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    // Clear existing data
    await Admin.deleteMany({});
    await Route.deleteMany({});
    await Bus.deleteMany({});
    await LiveState.deleteMany({});
    console.log('🗑️  Cleared existing data');

    // Create admin user
    await Admin.create({
      username: 'admin',
      password: 'admin123'
    });
    console.log('👤 Admin created: admin / admin123');

    const predefinedEmails = getPredefinedEmailsFromEnv();

    if (predefinedEmails.length > 0) {
      await syncPredefinedRecipients();
      console.log(`Seeded ${predefinedEmails.length} predefined notice email recipients`);
    } else {
      console.log('No predefined notice email recipients found in PREDEFINED_NOTICE_EMAILS');
    }

    // Scrape and create routes and buses based on timetable
    const timetable = await scrapeTimetable();
    for (const trip of timetable) {
      const departureTime = getTodayAt(trip.time);
      // Assume a standard trip duration is ~50 minutes for destination ETA
      const arrivalTime = new Date(departureTime.getTime() + 50 * 60000);

      const routeName = `${trip.from} to ${trip.to} (${trip.time}, Bus ${trip.busNo})`;
      const stops = getRouteStops(trip.from, trip.to, departureTime, arrivalTime);
      
      const route = await Route.create({
        routeName,
        stops
      });

      const busNumber = `Bus ${trip.busNo} (${trip.time})`;

      const bus = await Bus.create({
        busNumber,
        routeId: route._id,
        departureTime,
        gpsEnabled: true
      });

      // Initialize live state at the starting stop
      await LiveState.create({
        busId: bus._id,
        currentLat: stops[0].lat,
        currentLng: stops[0].lng,
        currentStopIndex: 0,
        progressFraction: 0
      });
    }

    console.log(`🗺️  Seeded ${timetable.length} LNMIIT Routes & Buses from the timetable`);
    console.log('📍 Live states initialized');
    console.log('\n🎉 Seed complete! Run "npm run dev" to start the server.');
    console.log('   Admin login: admin / admin123');
    
    process.exit(0);
  } catch (error) {
    console.error('❌ Seed error:', error);
    process.exit(1);
  }
}

seed();
