const mongoose = require('mongoose');

const busSchema = new mongoose.Schema({
  busNumber: { type: String, required: true, unique: true },
  routeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Route', required: true },
  departureTime: { type: Date, required: true },
  status: {
    type: String,
    enum: ['Not Yet Started', 'On Time', 'Delayed', 'Departed', 'In Transit', 'Arriving', 'Completed'],
    default: 'Not Yet Started'
  },
  delayMinutes: { type: Number, default: 0 },
  gpsEnabled: { type: Boolean, default: true }
}, { timestamps: true });

module.exports = mongoose.model('Bus', busSchema);
