require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { User, Provider, Category, Service } = require('./models');

(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  const names = ['Electrician', 'Plumber', 'Carpenter', 'Painter', 'AC Repair', 'Cleaning', 'Appliance Repair'];
  for (const name of names) await Category.updateOne({ name }, { name }, { upsert: true });
  const hash = await bcrypt.hash('admin123', 10);
  await User.updateOne({ email: 'admin@local.com' }, { name: 'Admin', email: 'admin@local.com', password: hash, role: 'admin' }, { upsert: true });
  if (!(await User.findOne({ email: 'ravi@local.com' }))) {
    const u = await User.create({ name: 'Ravi Kumar', email: 'ravi@local.com', phone: '9876543210', password: await bcrypt.hash('provider123', 10), role: 'provider' });
    const p = await Provider.create({ user: u._id, experience: 8, description: 'Licensed electrician for homes and shops.', serviceArea: 'Pollachi', verified: true });
    const cat = await Category.findOne({ name: 'Electrician' });
    await Service.create({ provider: p._id, category: cat._id, title: 'Home wiring & repairs', price: 500 });
  }
  console.log('Seeded. Admin: admin@local.com / admin123 | Provider: ravi@local.com / provider123');
  process.exit(0);
})();
