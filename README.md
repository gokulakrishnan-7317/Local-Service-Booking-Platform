# NearbyPro: Local Service Booking Platform (MERN)

Roles
- Admin (admin@gmail.com / admin123): live dashboard, all bookings with filters, creates and manages workers, categories, customers.
- Worker (created by admin, e.g. arun@gmail.com / worker123): receives requests by email + in-app alert, accepts or rejects,
  marks on the way / start work, and finishes ONLY with the OTP the customer holds (like Zomato/Swiggy).
- User: signs up with mobile number, finds workers, books, sees worker phone + email after acceptance, shares OTP at the end, rates.

Run: copy backend/.env.example to backend/.env (set MONGO_URI once + JWT_SECRET), then
  backend: npm install && npm run seed && npm run dev
  frontend: npm install && npm run dev   -> http://localhost:5173
Windows: double-click start-windows.bat after creating .env.

Real Gmail alerts: fill SMTP_* in .env (Gmail App Password). Without it, alerts show in the bell icon and backend console.

Fast mode: run start-fast.bat and open http://localhost:5000
