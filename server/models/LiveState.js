const mongoose = require('mongoose');

const liveStateSchema = new mongoose.Schema({
  busId: { type: mongoose.Schema.Types.ObjectId, ref: 'Bus', required: true, unique: true },
  currentLat: { type: Number, default: 0 },
  currentLng: { type: Number, default: 0 },
  currentStopIndex: { type: Number, default: 0 },
  progressFraction: { type: Number, default: 0 },
  manualOverride: { type: Boolean, default: false },
  lastUpdated: { type: Date, default: Date.now }
}, { timestamps: true });

module.exports = mongoose.model('LiveState', liveStateSchema);
