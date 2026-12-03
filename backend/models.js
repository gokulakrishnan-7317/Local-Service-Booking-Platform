const { Schema, model } = require('mongoose');
const ref = (n) => ({ type: Schema.Types.ObjectId, ref: n });

const User = model('User', new Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true },
  phone: String,
  password: { type: String, required: true }, // bcrypt hash only
  role: { type: String, enum: ['customer', 'provider', 'admin'], default: 'customer' },
}, { timestamps: true }));

const Provider = model('Provider', new Schema({
  user: ref('User'), experience: Number, description: String, serviceArea: String,
  verified: { type: Boolean, default: false },
  avgRating: { type: Number, default: 0 }, ratingCount: { type: Number, default: 0 },
}));

const Category = model('Category', new Schema({
  name: { type: String, required: true, unique: true }, description: String,
}));

const Service = model('Service', new Schema({
  provider: ref('Provider'), category: ref('Category'),
  title: { type: String, required: true }, price: { type: Number, required: true },
  active: { type: Boolean, default: true },
}));

const Booking = model('Booking', new Schema({
  reference: { type: String, unique: true },
  customer: ref('User'), provider: ref('Provider'), service: ref('Service'),
  date: Date, timeSlot: String, address: String, issue: String,
  status: { type: String, default: 'pending',
    enum: ['pending', 'accepted', 'rejected', 'on_the_way', 'in_progress', 'completed', 'cancelled'] },
  history: [{ status: String, by: ref('User'), note: String, at: { type: Date, default: Date.now } }],
}, { timestamps: true }));

const Review = model('Review', new Schema({
  booking: { ...ref('Booking'), unique: true }, customer: ref('User'), provider: ref('Provider'),
  rating: { type: Number, min: 1, max: 5, required: true }, comment: String,
}, { timestamps: true }));

module.exports = { User, Provider, Category, Service, Booking, Review };
