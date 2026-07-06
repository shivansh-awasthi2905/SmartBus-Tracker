const mongoose = require('mongoose');

const stopSchema = new mongoose.Schema({
  name: { type: String, required: true },
  lat: { type: Number, required: true },
  lng: { type: Number, required: true },
  scheduledTime: { type: Date, required: true }
}, { _id: false });

const routeSchema = new mongoose.Schema({
  routeName: { type: String, required: true, unique: true },
  stops: [stopSchema]
}, { timestamps: true });

routeSchema.virtual('finalDestination').get(function () {
  if (this.stops && this.stops.length > 0) {
    return this.stops[this.stops.length - 1].name;
  }
  return '';
});

routeSchema.set('toJSON', { virtuals: true });
routeSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Route', routeSchema);
