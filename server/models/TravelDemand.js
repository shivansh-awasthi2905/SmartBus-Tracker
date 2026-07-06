const mongoose = require('mongoose');

const travelDemandSchema = new mongoose.Schema({
  email: {
    type: String,
    required: true,
    trim: true,
    lowercase: true
  },
  date: {
    type: Date,
    required: true
  },
  timeSlot: {
    type: String,
    required: true,
    trim: true
  },
  direction: {
    type: String,
    required: true,
    enum: ['College to City', 'City to College']
  },
  submittedAt: {
    type: Date,
    default: Date.now
  },
  batchId: {
    type: String,
    default: ''
  }
});

// Prevent duplicate submissions: same student, same date, same direction
travelDemandSchema.index({ email: 1, date: 1, direction: 1 }, { unique: true });

module.exports = mongoose.model('TravelDemand', travelDemandSchema);
