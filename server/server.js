require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const connectDB = require('./config/db');

const authRoutes = require('./routes/authRoutes');
const busRoutes = require('./routes/busRoutes');
const trackingRoutes = require('./routes/trackingRoutes');
const noticeRoutes = require('./routes/noticeRoutes');
const demandRoutes = require('./routes/demandRoutes');

const app = express();

// Middleware
app.use(cors());
app.use(express.json({ limit: '5mb' }));

// Serve static frontend files
app.use(express.static(path.join(__dirname, '..', 'public')));

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/buses', busRoutes);
app.use('/api/tracking', trackingRoutes);
app.use('/api/notices', noticeRoutes);
app.use('/api/demand', demandRoutes);

// Fallback — serve index.html for any non-API route
app.get('*', (req, res) => {
  if (!req.path.startsWith('/api')) {
    res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
  }
});

// Start server
const PORT = process.env.PORT || 3000;

connectDB().then(() => {
  app.listen(PORT, () => {
    console.log(`\n🚌 Bus Tracker server running on http://localhost:${PORT}`);
    console.log(`   📋 Departure Board: http://localhost:${PORT}`);
    console.log(`   🔐 Admin Panel:     http://localhost:${PORT}/admin.html`);
    console.log(`   🗺️  Map View:        http://localhost:${PORT}/map.html?id=<busId>\n`);
  });
});
