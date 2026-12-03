require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { User, Provider, Category, Service, Booking, Review } = require('./models');

const app = express();
app.use(cors({ origin: process.env.CLIENT_ORIGIN || '*' }));
app.use(express.json());

const h = (fn) => (req, res, next) => fn(req, res, next).catch(next);
const fail = (msg, code = 400) => Object.assign(new Error(msg), { code });
const sign = (u) => jwt.sign({ id: u._id, role: u.role }, process.env.JWT_SECRET, { expiresIn: '7d' });
const safe = (u) => ({ id: u._id, name: u.name, email: u.email, phone: u.phone, role: u.role });

// ---- auth middleware (role-based access) ----
const auth = (...roles) => h(async (req, res, next) => {
  const t = (req.headers.authorization || '').replace('Bearer ', '');
  try { req.auth = jwt.verify(t, process.env.JWT_SECRET); } catch { throw fail('Please log in', 401); }
  if (roles.length && !roles.includes(req.auth.role)) throw fail('Not allowed', 403);
  req.user = await User.findById(req.auth.id);
  if (!req.user) throw fail('Account not found', 401);
  next();
});
const myProvider = async (req) => {
  const p = await Provider.findOne({ user: req.user._id });
  if (!p) throw fail('Provider profile not found', 404);
  return p;
};

// ---- Auth ----
app.post('/api/auth/register', h(async (req, res) => {
  const { name, email, phone, password, role } = req.body;
  if (!name || !/^\S+@\S+\.\S+$/.test(email || '')) throw fail('Enter a name and a valid email');
  if (!password || password.length < 6) throw fail('Password must be at least 6 characters');
  if (phone && !/^[0-9+\- ]{7,15}$/.test(phone)) throw fail('Enter a valid phone number');
  if (await User.findOne({ email: email.toLowerCase() })) throw fail('Email is already registered');
  const r = role === 'provider' ? 'provider' : 'customer';
  const user = await User.create({ name, email, phone, role: r, password: await bcrypt.hash(password, 10) });
  if (r === 'provider') await Provider.create({ user: user._id });
  res.status(201).json({ token: sign(user), user: safe(user) });
}));

app.post('/api/auth/login', h(async (req, res) => {
  const user = await User.findOne({ email: (req.body.email || '').toLowerCase() });
  if (!user || !(await bcrypt.compare(req.body.password || '', user.password))) throw fail('Incorrect email or password', 401);
  res.json({ token: sign(user), user: safe(user) });
}));

app.get('/api/auth/me', auth(), (req, res) => res.json(safe(req.user)));

// ---- Discovery ----
app.get('/api/categories', h(async (req, res) => res.json(await Category.find().sort('name'))));

app.get('/api/services', h(async (req, res) => {
  const { category, q } = req.query;
  const f = { active: true };
  if (category) f.category = category;
  let list = await Service.find(f).populate('category')
    .populate({ path: 'provider', populate: { path: 'user', select: 'name' } });
  list = list.filter((s) => s.provider && s.provider.user);
  if (q) {
    const r = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    list = list.filter((s) => r.test(s.title) || r.test(s.provider.user.name) || r.test(s.provider.serviceArea || ''));
  }
  res.json(list);
}));

app.get('/api/providers/:id', h(async (req, res) => {
  const provider = await Provider.findById(req.params.id).populate('user', 'name');
  if (!provider) throw fail('Provider not found', 404);
  const services = await Service.find({ provider: provider._id, active: true }).populate('category');
  const reviews = await Review.find({ provider: provider._id }).populate('customer', 'name').sort('-createdAt');
  res.json({ provider, services, reviews });
}));

// ---- Provider self-management ----
app.get('/api/provider/me', auth('provider'), h(async (req, res) => {
  const provider = await myProvider(req);
  res.json({ provider, services: await Service.find({ provider: provider._id }).populate('category') });
}));

app.put('/api/provider/me', auth('provider'), h(async (req, res) => {
  const p = await myProvider(req);
  const { experience, description, serviceArea } = req.body;
  Object.assign(p, { experience, description, serviceArea });
  res.json(await p.save());
}));

app.post('/api/provider/services', auth('provider'), h(async (req, res) => {
  const p = await myProvider(req);
  const { title, price, category } = req.body;
  if (!title || !(price >= 0) || !category) throw fail('Title, price and category are required');
  res.status(201).json(await Service.create({ provider: p._id, title, price, category }));
}));

app.delete('/api/provider/services/:id', auth('provider'), h(async (req, res) => {
  const p = await myProvider(req);
  await Service.updateOne({ _id: req.params.id, provider: p._id }, { active: false });
  res.json({ ok: true });
}));

// ---- Bookings ----
const FLOW = {
  pending: ['accepted', 'rejected', 'cancelled'],
  accepted: ['on_the_way', 'in_progress', 'cancelled'],
  on_the_way: ['in_progress'],
  in_progress: ['completed'],
};
const PROVIDER_SET = ['accepted', 'rejected', 'on_the_way', 'in_progress', 'completed'];

app.post('/api/bookings', auth('customer'), h(async (req, res) => {
  const { serviceId, date, timeSlot, address, issue } = req.body;
  const service = await Service.findById(serviceId);
  if (!service || !service.active) throw fail('Service not available', 404);
  if (!date || !timeSlot || !address || !issue) throw fail('Date, time, address and issue are required');
  const d = new Date(date);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  if (isNaN(d) || d < today) throw fail('Choose a date that is today or later');
  const live = ['pending', 'accepted', 'on_the_way', 'in_progress'];
  if (await Booking.findOne({ customer: req.user._id, service: service._id, date: d, timeSlot, status: { $in: live } }))
    throw fail('You already requested this service for that slot');
  if (await Booking.findOne({ provider: service.provider, date: d, timeSlot, status: { $in: ['accepted', 'on_the_way', 'in_progress'] } }))
    throw fail('Provider is already booked for that slot. Pick another time.');
  const reference = 'LSB-' + Date.now().toString(36).toUpperCase() + Math.floor(Math.random() * 90 + 10);
  const b = await Booking.create({
    reference, customer: req.user._id, provider: service.provider, service: service._id,
    date: d, timeSlot, address, issue,
    history: [{ status: 'pending', by: req.user._id, note: 'Request submitted' }],
  });
  res.status(201).json(b);
}));

app.get('/api/bookings', auth('customer', 'provider', 'admin'), h(async (req, res) => {
  const f = {};
  if (req.user.role === 'customer') f.customer = req.user._id;
  if (req.user.role === 'provider') f.provider = (await myProvider(req))._id;
  const list = await Booking.find(f).sort('-createdAt')
    .populate('service', 'title price').populate('customer', 'name phone')
    .populate({ path: 'provider', populate: { path: 'user', select: 'name' } });
  const reviewed = new Set((await Review.find({ booking: { $in: list.map((b) => b._id) } })).map((r) => String(r.booking)));
  res.json(list.map((b) => ({ ...b.toObject(), reviewed: reviewed.has(String(b._id)) })));
}));

app.patch('/api/bookings/:id/status', auth('customer', 'provider'), h(async (req, res) => {
  const { status, note } = req.body;
  const b = await Booking.findById(req.params.id);
  if (!b) throw fail('Booking not found', 404);
  if (req.user.role === 'customer') {
    if (String(b.customer) !== String(req.user._id) || status !== 'cancelled') throw fail('Not allowed', 403);
  } else {
    if (String(b.provider) !== String((await myProvider(req))._id) || !PROVIDER_SET.includes(status)) throw fail('Not allowed', 403);
  }
  if (!(FLOW[b.status] || []).includes(status)) throw fail(`Cannot change from ${b.status} to ${status}`);
  if (['cancelled', 'rejected'].includes(status) && !note) throw fail('Please add a reason');
  b.status = status;
  b.history.push({ status, by: req.user._id, note });
  res.json(await b.save());
}));

// ---- Reviews ----
app.post('/api/reviews', auth('customer'), h(async (req, res) => {
  const { bookingId, rating, comment } = req.body;
  const b = await Booking.findById(bookingId);
  if (!b || String(b.customer) !== String(req.user._id)) throw fail('Booking not found', 404);
  if (b.status !== 'completed') throw fail('You can review only completed bookings');
  if (await Review.findOne({ booking: b._id })) throw fail('Already reviewed');
  if (!(rating >= 1 && rating <= 5)) throw fail('Rating must be 1 to 5');
  const r = await Review.create({ booking: b._id, customer: req.user._id, provider: b.provider, rating, comment });
  const all = await Review.find({ provider: b.provider });
  await Provider.findByIdAndUpdate(b.provider, {
    ratingCount: all.length, avgRating: +(all.reduce((s, x) => s + x.rating, 0) / all.length).toFixed(1),
  });
  res.status(201).json(r);
}));

// ---- Admin ----
app.get('/api/admin/overview', auth('admin'), h(async (req, res) => {
  const [users, providers, bookings] = await Promise.all([
    User.countDocuments(), Provider.find().populate('user', 'name email'), Booking.countDocuments(),
  ]);
  res.json({ users, bookings, providers });
}));
app.patch('/api/admin/providers/:id/verify', auth('admin'), h(async (req, res) =>
  res.json(await Provider.findByIdAndUpdate(req.params.id, { verified: !!req.body.verified }, { new: true }))));
app.post('/api/admin/categories', auth('admin'), h(async (req, res) => {
  if (!req.body.name) throw fail('Category name is required');
  res.status(201).json(await Category.create({ name: req.body.name, description: req.body.description }));
}));

app.use((err, req, res, next) => {
  const dup = err.code === 11000;
  const status = !dup && typeof err.code === 'number' && err.code < 600 ? err.code : 400;
  res.status(status).json({ error: dup ? 'Duplicate value' : err.message });
});

mongoose.connect(process.env.MONGO_URI)
  .then(() => app.listen(process.env.PORT || 5000, () => console.log('API on port ' + (process.env.PORT || 5000) + ', MongoDB connected')))
  .catch((e) => { console.error('MongoDB connection failed:', e.message); process.exit(1); });
