const mongoose = require('mongoose');

const demandAlertSchema = new mongoose.Schema({
  date: {
    type: Date,
    required: true
  },
  timeSlot: {
    type: String,
    required: true
  },
  direction: {
    type: String,
    required: true,
    enum: ['College to City', 'City to College']
  },
  totalDemand: {
    type: Number,
    required: true
  },
  existingCapacity: {
    type: Number,
    required: true
  },
  extraStudents: {
    type: Number,
    required: true
  },
  extraBusesNeeded: {
    type: Number,
    required: true
  },
  status: {
    type: String,
    enum: ['pending', 'resolved', 'dismissed'],
    default: 'pending'
  },
  resolvedAt: {
    type: Date,
    default: null
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

// One alert per date+time+direction combination
demandAlertSchema.index({ date: 1, timeSlot: 1, direction: 1 }, { unique: true });

module.exports = mongoose.model('DemandAlert', demandAlertSchema);
