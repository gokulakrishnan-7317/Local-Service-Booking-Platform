import { useEffect, useState } from 'react';
import { api } from './api.js';

const SLOTS = ['09:00-11:00', '11:00-13:00', '14:00-16:00', '16:00-18:00'];
const label = (s) => s.replace(/_/g, ' ');
const Stars = ({ n }) => <span aria-label={`${n} stars`}>{'★'.repeat(Math.round(n))}{'☆'.repeat(5 - Math.round(n))}</span>;
const Msg = ({ e, ok }) => (e ? <div className="err" role="alert">{e}</div> : ok ? <div className="ok">{ok}</div> : null);

export default function App() {
  const [user, setUser] = useState(null);
  const [view, setView] = useState('browse');

  useEffect(() => {
    if (localStorage.getItem('token')) api('/auth/me').then(setUser).catch(() => localStorage.removeItem('token'));
  }, []);
  const logout = () => { localStorage.removeItem('token'); setUser(null); setView('browse'); };
  const tabs = [['browse', 'Find services'],
    ...(user?.role === 'customer' ? [['bookings', 'My bookings']] : []),
    ...(user?.role === 'provider' ? [['provider', 'My work']] : []),
    ...(user?.role === 'admin' ? [['admin', 'Admin']] : [])];

  return (
    <>
      <header>
        <b>NearbyPro</b>
        <nav>
          {tabs.map(([k, t]) => <button key={k} className={view === k ? 'on' : ''} onClick={() => setView(k)}>{t}</button>)}
          {user ? <button onClick={logout}>Log out ({user.name})</button> : <button className={view === 'auth' ? 'on' : ''} onClick={() => setView('auth')}>Log in / Sign up</button>}
        </nav>
      </header>
      <main>
        {view === 'browse' && <Browse user={user} goLogin={() => setView('auth')} goBookings={() => setView('bookings')} />}
        {view === 'auth' && <Auth onDone={(u) => { setUser(u); setView(u.role === 'provider' ? 'provider' : u.role === 'admin' ? 'admin' : 'browse'); }} />}
        {view === 'bookings' && <Bookings />}
        {view === 'provider' && <ProviderDash />}
        {view === 'admin' && <Admin />}
      </main>
    </>
  );
}

function Auth({ onDone }) {
  const [mode, setMode] = useState('login');
  const [f, setF] = useState({ role: 'customer' });
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    try {
      const d = await api(`/auth/${mode}`, 'POST', f);
      localStorage.setItem('token', d.token); onDone(d.user);
    } catch (x) { setErr(x.message); }
  };
  return (
    <form className="panel" onSubmit={submit} style={{ maxWidth: 440, margin: '0 auto' }}>
      <h2>{mode === 'login' ? 'Log in' : 'Create your account'}</h2>
      {mode === 'register' && <>
        <label>Full name</label><input required onChange={set('name')} />
        <label>Phone</label><input onChange={set('phone')} />
        <label>I want to</label>
        <select value={f.role} onChange={set('role')}><option value="customer">Book services</option><option value="provider">Offer services</option></select>
      </>}
      <label>Email</label><input type="email" required onChange={set('email')} />
      <label>Password</label><input type="password" required minLength={6} onChange={set('password')} />
      <Msg e={err} />
      <div className="row" style={{ marginTop: '1rem' }}>
        <button className="btn">{mode === 'login' ? 'Log in' : 'Create account'}</button>
        <button type="button" className="btn alt" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
          {mode === 'login' ? 'Need an account?' : 'Have an account?'}
        </button>
      </div>
    </form>
  );
}

function Browse({ user, goLogin, goBookings }) {
  const [cats, setCats] = useState([]);
  const [cat, setCat] = useState('');
  const [q, setQ] = useState('');
  const [list, setList] = useState([]);
  const [book, setBook] = useState(null);
  const [detail, setDetail] = useState(null);

  useEffect(() => { api('/categories').then(setCats); }, []);
  useEffect(() => {
    const t = setTimeout(() => api(`/services?category=${cat}&q=${encodeURIComponent(q)}`).then(setList), 250);
    return () => clearTimeout(t);
  }, [cat, q]);

  return (
    <>
      <section className="hero">
        <h1>Trusted local help, booked in minutes</h1>
        <p>Compare electricians, plumbers, cleaners and more by experience, price and reviews, then request a time that suits you.</p>
      </section>
      <div className="row"><input placeholder="Search by service, provider or area" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" /></div>
      <div className="chips">
        <button className={'chip ' + (cat === '' ? 'on' : '')} onClick={() => setCat('')}>All</button>
        {cats.map((c) => <button key={c._id} className={'chip ' + (cat === c._id ? 'on' : '')} onClick={() => setCat(c._id)}>{c.name}</button>)}
      </div>
      {list.length === 0 && <p className="empty">No providers match yet. Try another category or search term.</p>}
      {list.map((s) => (
        <div className="item" key={s._id}>
          <div>
            <h3>{s.title}</h3>
            <div>{s.provider.user.name} {s.provider.verified && <span className="tag">Verified</span>}<span className="tag">{s.category?.name}</span></div>
            <div className="meta">
              {s.provider.serviceArea || 'Area not set'} · {s.provider.experience ?? 0} yrs experience ·{' '}
              {s.provider.ratingCount ? <><Stars n={s.provider.avgRating} /> {s.provider.avgRating} ({s.provider.ratingCount})</> : 'No reviews yet'}
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div className="price">₹{s.price}</div>
            <div className="row" style={{ justifyContent: 'flex-end', marginTop: '.5rem' }}>
              <button className="btn alt" onClick={() => api('/providers/' + s.provider._id).then(setDetail)}>Reviews</button>
              <button className="btn" onClick={() => (user?.role === 'customer' ? setBook(s) : user ? alert('Only customer accounts can book') : goLogin())}>Book</button>
            </div>
          </div>
        </div>
      ))}
      {detail && (
        <div className="panel">
          <h3>{detail.provider.user.name}: reviews</h3>
          <p className="meta">{detail.provider.description}</p>
          {detail.reviews.length === 0 && <p className="meta">No reviews yet.</p>}
          {detail.reviews.map((r) => <p key={r._id}><Stars n={r.rating} /> <b>{r.customer?.name}</b>: {r.comment}</p>)}
          <button className="btn alt" onClick={() => setDetail(null)}>Close</button>
        </div>
      )}
      {book && <BookForm s={book} onClose={() => setBook(null)} onDone={goBookings} />}
    </>
  );
}

function BookForm({ s, onClose, onDone }) {
  const [f, setF] = useState({ timeSlot: SLOTS[0] });
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    try { await api('/bookings', 'POST', { ...f, serviceId: s._id }); onDone(); } catch (x) { setErr(x.message); }
  };
  return (
    <form className="panel" onSubmit={submit}>
      <h3>Request: {s.title}</h3>
      <div className="grid2">
        <div><label>Preferred date</label><input type="date" required min={new Date().toISOString().slice(0, 10)} onChange={set('date')} /></div>
        <div><label>Time slot</label><select value={f.timeSlot} onChange={set('timeSlot')}>{SLOTS.map((t) => <option key={t}>{t}</option>)}</select></div>
      </div>
      <label>Service address</label><input required onChange={set('address')} />
      <label>What needs fixing?</label><textarea required rows={3} onChange={set('issue')} />
      <Msg e={err} />
      <div className="row" style={{ marginTop: '.8rem' }}><button className="btn">Send request</button><button type="button" className="btn alt" onClick={onClose}>Cancel</button></div>
    </form>
  );
}

function BookingCard({ b, actions }) {
  return (
    <div className="item">
      <div>
        <h3>{b.service?.title} <span className={'tag st-' + b.status}>{label(b.status)}</span></h3>
        <div className="meta">Ref {b.reference} · {new Date(b.date).toLocaleDateString()} · {b.timeSlot}</div>
        <div className="meta">{b.address} · {b.issue}</div>
        <div className="hist">{b.history.map((h) => `${label(h.status)}${h.note ? ` (${h.note})` : ''}`).join(' → ')}</div>
      </div>
      <div className="row">{actions}</div>
    </div>
  );
}

function Bookings() {
  const [list, setList] = useState([]);
  const [err, setErr] = useState('');
  const [rev, setRev] = useState(null);
  const load = () => api('/bookings').then(setList);
  useEffect(() => { load(); }, []);
  const cancel = async (b) => {
    const note = prompt('Reason for cancelling?'); if (!note) return;
    try { await api(`/bookings/${b._id}/status`, 'PATCH', { status: 'cancelled', note }); load(); } catch (x) { setErr(x.message); }
  };
  const review = async (e) => {
    e.preventDefault();
    try { await api('/reviews', 'POST', { bookingId: rev._id, rating: +rev.rating || 5, comment: rev.comment }); setRev(null); load(); } catch (x) { setErr(x.message); }
  };
  return (
    <>
      <h2>My bookings</h2><Msg e={err} />
      {list.length === 0 && <p className="empty">No bookings yet. Find a service and send your first request.</p>}
      {list.map((b) => (
        <BookingCard key={b._id} b={b} actions={<>
          {['pending', 'accepted'].includes(b.status) && <button className="btn bad" onClick={() => cancel(b)}>Cancel</button>}
          {b.status === 'completed' && !b.reviewed && <button className="btn" onClick={() => setRev({ ...b, rating: 5 })}>Leave a review</button>}
        </>} />
      ))}
      {rev && (
        <form className="panel" onSubmit={review}>
          <h3>Review {rev.service?.title}</h3>
          <label>Rating</label>
          <select value={rev.rating} onChange={(e) => setRev({ ...rev, rating: e.target.value })}>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} stars</option>)}</select>
          <label>Feedback</label><textarea rows={3} onChange={(e) => setRev({ ...rev, comment: e.target.value })} />
          <div className="row" style={{ marginTop: '.8rem' }}><button className="btn">Submit review</button><button type="button" className="btn alt" onClick={() => setRev(null)}>Cancel</button></div>
        </form>
      )}
    </>
  );
}

function ProviderDash() {
  const [me, setMe] = useState(null);
  const [cats, setCats] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [p, setP] = useState({});
  const [s, setS] = useState({});
  const [msg, setMsg] = useState({});
  const load = async () => {
    const d = await api('/provider/me'); setMe(d); setP(d.provider);
    setBookings(await api('/bookings'));
  };
  useEffect(() => { load(); api('/categories').then(setCats); }, []);
  const run = async (fn, ok) => { try { await fn(); setMsg({ ok }); load(); } catch (x) { setMsg({ e: x.message }); } };
  const setStatus = (b, status) => {
    let note = '';
    if (status === 'rejected') { note = prompt('Reason for rejecting?'); if (!note) return; }
    run(() => api(`/bookings/${b._id}/status`, 'PATCH', { status, note }), 'Booking updated');
  };
  const NEXT = { pending: ['accepted', 'rejected'], accepted: ['on_the_way', 'in_progress'], on_the_way: ['in_progress'], in_progress: ['completed'] };
  if (!me) return null;
  return (
    <>
      <h2>My work</h2>
      <Msg e={msg.e} ok={msg.ok} />
      {!me.provider.verified && <div className="err">Your profile is waiting for admin verification. You can still set it up.</div>}
      <div className="panel">
        <h3>Incoming requests</h3>
        {bookings.length === 0 && <p className="meta">No requests yet.</p>}
        {bookings.map((b) => (
          <BookingCard key={b._id} b={{ ...b, issue: `${b.customer?.name} (${b.customer?.phone || 'no phone'}): ${b.issue}` }}
            actions={(NEXT[b.status] || []).map((n) => <button key={n} className={'btn ' + (n === 'rejected' ? 'bad' : '')} onClick={() => setStatus(b, n)}>Mark {label(n)}</button>)} />
        ))}
      </div>
      <form className="panel" onSubmit={(e) => { e.preventDefault(); run(() => api('/provider/me', 'PUT', p), 'Profile saved'); }}>
        <h3>Professional profile</h3>
        <div className="grid2">
          <div><label>Years of experience</label><input type="number" min="0" value={p.experience ?? ''} onChange={(e) => setP({ ...p, experience: e.target.value })} /></div>
          <div><label>Service area</label><input value={p.serviceArea || ''} onChange={(e) => setP({ ...p, serviceArea: e.target.value })} /></div>
        </div>
        <label>About your work</label><textarea rows={3} value={p.description || ''} onChange={(e) => setP({ ...p, description: e.target.value })} />
        <button className="btn" style={{ marginTop: '.8rem' }}>Save profile</button>
      </form>
      <div className="panel">
        <h3>Services and charges</h3>
        {me.services.filter((x) => x.active).map((x) => (
          <div className="row" key={x._id} style={{ justifyContent: 'space-between', marginBottom: '.4rem' }}>
            <span>{x.title} <span className="tag">{x.category?.name}</span> ₹{x.price}</span>
            <button className="btn bad" onClick={() => run(() => api('/provider/services/' + x._id, 'DELETE'), 'Service removed')}>Remove</button>
          </div>
        ))}
        <form className="row" style={{ marginTop: '.8rem' }} onSubmit={(e) => { e.preventDefault(); run(() => api('/provider/services', 'POST', s), 'Service added'); }}>
          <input placeholder="Service title" required onChange={(e) => setS({ ...s, title: e.target.value })} />
          <input type="number" min="0" placeholder="Price (₹)" required onChange={(e) => setS({ ...s, price: +e.target.value })} />
          <select required defaultValue="" onChange={(e) => setS({ ...s, category: e.target.value })}><option value="" disabled>Category</option>{cats.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}</select>
          <button className="btn">Add service</button>
        </form>
      </div>
    </>
  );
}

function Admin() {
  const [d, setD] = useState(null);
  const [name, setName] = useState('');
  const [msg, setMsg] = useState({});
  const load = () => api('/admin/overview').then(setD);
  useEffect(() => { load(); }, []);
  if (!d) return null;
  return (
    <>
      <h2>Administration</h2>
      <p className="meta">{d.users} users · {d.providers.length} providers · {d.bookings} bookings</p>
      <Msg e={msg.e} ok={msg.ok} />
      <div className="panel">
        <h3>Provider verification</h3>
        {d.providers.map((p) => (
          <div className="row" key={p._id} style={{ justifyContent: 'space-between', marginBottom: '.4rem' }}>
            <span>{p.user?.name} ({p.user?.email}) {p.verified && <span className="tag">Verified</span>}</span>
            <button className={'btn ' + (p.verified ? 'bad' : '')} onClick={() => api(`/admin/providers/${p._id}/verify`, 'PATCH', { verified: !p.verified }).then(load)}>{p.verified ? 'Remove verification' : 'Verify'}</button>
          </div>
        ))}
      </div>
      <form className="panel row" onSubmit={(e) => { e.preventDefault(); api('/admin/categories', 'POST', { name }).then(() => { setMsg({ ok: 'Category added' }); setName(''); }).catch((x) => setMsg({ e: x.message })); }}>
        <input placeholder="New category name" value={name} onChange={(e) => setName(e.target.value)} required />
        <button className="btn">Add category</button>
      </form>
    </>
  );
}
