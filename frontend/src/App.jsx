import { useEffect, useRef, useState } from 'react';
import { api } from './api.js';
import { DISTRICTS, nearest } from './districts.js';

function Modal({ onClose, children }) {
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    addEventListener('keydown', k); document.body.style.overflow = 'hidden';
    return () => { removeEventListener('keydown', k); document.body.style.overflow = ''; };
  }, []);
  return <div className="back"><div className="modal" role="dialog" aria-modal="true"><button type="button" className="x" onClick={onClose} aria-label="Close">✕</button>{children}</div></div>;
}

function Locate({ pick, onClose }) {
  const [q, setQ] = useState('');
  const [msg, setMsg] = useState('');
  const current = () => {
    if (!navigator.geolocation) return setMsg('Location is not supported. Choose a district below.');
    setMsg('Finding your location…');
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      const d = nearest(coords.latitude, coords.longitude);
      d ? pick(d) : setMsg('You seem to be outside Tamil Nadu. Choose a district below.');
    }, () => setMsg('Could not read your location. Allow access or choose a district.'), { timeout: 10000 });
  };
  return <Modal onClose={onClose}><h2>Where do you need help?</h2>
    <button className="btn wide" onClick={current}>📍 Use my current location</button>
    {msg && <p className="meta">{msg}</p>}
    <input placeholder="Search Tamil Nadu district" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search district" />
    <div className="districts">{['', ...DISTRICTS].filter((d) => d.toLowerCase().includes(q.toLowerCase())).map((d) => <button key={d} className="chip" onClick={() => pick(d)}>{d || 'All Tamil Nadu'}</button>)}</div>
  </Modal>;
}

const SLOTS = ['09:00-11:00', '11:00-13:00', '14:00-16:00', '16:00-18:00'];
const ICON = { Electrician: '⚡', Plumber: '🚰', Carpenter: '🪚', Painter: '🎨', 'AC Repair': '❄️', Cleaning: '🧹', 'Appliance Repair': '🔌' };
const ST = ['pending', 'accepted', 'on_the_way', 'working', 'completed', 'rejected', 'cancelled'];
const label = (s) => s.replace(/_/g, ' ');
const fmt = (d) => new Date(d).toLocaleDateString();
const Stars = ({ n }) => <span aria-label={`${n} stars`}>{'★'.repeat(Math.round(n))}{'☆'.repeat(5 - Math.round(n))}</span>;
const Msg = ({ e, ok }) => (e ? <div className="err" role="alert">{e}</div> : ok ? <div className="ok">{ok}</div> : null);

export default function App() {
  const [user, setUser] = useState(null);
  const [view, setView] = useState('browse');
  const [district, setDistrict] = useState(localStorage.getItem('district') || '');
  const [locate, setLocate] = useState(false);
  const pick = (d) => { setDistrict(d); localStorage.setItem('district', d); setLocate(false); setView('browse'); };
  useEffect(() => {
    if (localStorage.getItem('token')) api('/auth/me').then(setUser).catch(() => localStorage.removeItem('token'));
  }, []);
  const logout = () => { localStorage.removeItem('token'); setUser(null); setView('browse'); };
  const role = user?.role;
  return (
    <>
      <header>
        <b className="logo"><i>N</i>NearbyPro{role && role !== 'user' && <span className="tag">{role}</span>}</b>
        {(!role || role === 'user') && <button className="loc" onClick={() => setLocate(true)}>📍 <b>{district || 'All Tamil Nadu'}</b> ▾</button>}
        <nav>
          {(!role || role === 'user') && <button className={view === 'browse' ? 'on' : ''} onClick={() => setView('browse')}>Find workers</button>}
          {role === 'user' && <button className={view === 'bookings' ? 'on' : ''} onClick={() => setView('bookings')}>My bookings</button>}
          {user && <Notifs />}
          {user ? <button onClick={logout}>Log out ({user.name})</button>
            : <button className={view === 'auth' ? 'on' : ''} onClick={() => setView('auth')}>Log in / Sign up</button>}
        </nav>
      </header>
      {locate && <Locate pick={pick} onClose={() => setLocate(false)} />}
      <main>
        {role === 'admin' ? <Admin /> : role === 'worker' ? <WorkerDash /> : <>
          {view === 'browse' && <Browse district={district} user={user} goLogin={() => setView('auth')} goBookings={() => setView('bookings')} />}
          {view === 'auth' && <Auth onDone={(u) => { setUser(u); setView('browse'); }} />}
          {view === 'bookings' && <UserBookings />}
        </>}
      </main>
      <footer>NearbyPro · Local service booking platform · College project</footer>
    </>
  );
}

function Notifs() {
  const [list, setList] = useState([]);
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const last = useRef(null);
  const load = () => !document.hidden && api('/notifications').then((l) => {
    if (last.current !== null && l[0] && l[0]._id !== last.current && !l[0].read) { setToast(l[0]); setTimeout(() => setToast(null), 5000); }
    last.current = l[0]?._id || ''; setList(l);
  }).catch(() => {});
  useEffect(() => { load(); const t = setInterval(load, 10000); return () => clearInterval(t); }, []);
  const unread = list.filter((n) => !n.read).length;
  const close = () => { setOpen(false); if (unread) api('/notifications/read', 'POST').then(load); };
  const ago = (d) => { const m = Math.floor((Date.now() - new Date(d)) / 60000); return m < 1 ? 'Just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.floor(m / 60)} h ago` : fmt(d); };
  return (
    <>
      <button onClick={() => (open ? close() : setOpen(true))} aria-label="Notifications">🔔{unread > 0 && <b className="dot">{unread}</b>}</button>
      {open && <><div className="shade" onClick={close} /><div className="notif"><h3>Notifications</h3>
        {list.length === 0 && <p className="meta">No notifications yet.</p>}
        {list.map((n) => <div key={n._id} className={n.read ? '' : 'new'}><b>{n.subject}</b><p>{n.text}</p><small>{ago(n.createdAt)}</small></div>)}
      </div></>}
      {toast && <div className="toast" role="status"><b>🔔 {toast.subject}</b><p>{toast.text}</p></div>}
    </>
  );
}

function Auth({ onDone }) {
  const [mode, setMode] = useState('login');
  const [f, setF] = useState({});
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    try { const d = await api(`/auth/${mode}`, 'POST', f); localStorage.setItem('token', d.token); onDone(d.user); }
    catch (x) { setErr(x.message); }
  };
  return (
    <div className="auth"><aside><h1>Home help, booked in a minute.</h1><p>Trusted workers across Tamil Nadu.</p><ul><li>⚡ Choose your district</li><li>🗓 Pick a time slot</li><li>🔐 Close the job with your OTP</li></ul></aside>
    <form onSubmit={submit}>
      <h2>{mode === 'login' ? 'Log in' : 'Create your account'}</h2>
      <p className="meta">{mode === 'login' ? 'Admins, workers and customers all log in here.' : 'Customer sign-up. Workers are added by the admin.'}</p>
      {mode === 'register' && <><label>Full name</label><input required onChange={set('name')} /><label>Mobile number</label><input required inputMode="tel" onChange={set('phone')} /></>}
      <label>Email</label><input type="email" required onChange={set('email')} />
      <label>Password</label><input type="password" required minLength={6} onChange={set('password')} />
      <Msg e={err} />
      <div className="row" style={{ marginTop: '1rem' }}>
        <button className="btn">{mode === 'login' ? 'Log in' : 'Create account'}</button>
        <button type="button" className="btn alt" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>{mode === 'login' ? 'New customer?' : 'Have an account?'}</button>
      </div>
    </form></div>
  );
}

/* ---------- Shared: filters and booking card ---------- */
function useFilter(list) {
  const [f, setF] = useState({ status: '', q: '', cat: '', worker: '', from: '', to: '' });
  const text = f.q.toLowerCase();
  const out = list.filter((b) => (!f.status || b.status === f.status) && (!f.cat || b.category?._id === f.cat) && (!f.worker || b.worker?._id === f.worker)
    && (!f.from || new Date(b.date) >= new Date(f.from)) && (!f.to || new Date(b.date) <= new Date(f.to))
    && (!text || JSON.stringify([b.reference, b.worker?.name, b.user?.name, b.address, b.issue]).toLowerCase().includes(text)));
  return [f, setF, out];
}

function FilterBar({ f, setF, admin, workers = [], cats = [] }) {
  const s = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <div className="filters">
      <input placeholder="Search ref, name, address" value={f.q} onChange={s('q')} aria-label="Search" />
      <select value={f.status} onChange={s('status')} aria-label="Status"><option value="">All statuses</option>{ST.map((x) => <option key={x} value={x}>{label(x)}</option>)}</select>
      {admin && <>
        <select value={f.cat} onChange={s('cat')} aria-label="Category"><option value="">All categories</option>{cats.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}</select>
        <select value={f.worker} onChange={s('worker')} aria-label="Worker"><option value="">All workers</option>{workers.map((w) => <option key={w._id} value={w._id}>{w.name}</option>)}</select>
      </>}
      <input type="date" value={f.from} onChange={s('from')} aria-label="From date" />
      <input type="date" value={f.to} onChange={s('to')} aria-label="To date" />
    </div>
  );
}

function BookingCard({ b, role, actions }) {
  const other = role === 'user' ? b.worker : b.user;
  const time = (x) => new Date(x.at).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  return (
    <div className="item">
      <div style={{ flex: 1, minWidth: 240 }}>
        <h3>{ICON[b.category?.name] || '🔧'} {b.category?.name} <span className={'tag st-' + b.status}>{label(b.status)}</span></h3>
        <div className="meta">Ref {b.reference} · {fmt(b.date)} · {b.timeSlot} · ₹{b.price}</div>
        {role === 'admin'
          ? <div className="contact">Customer <b>{b.user?.name}</b> 📞 {b.user?.phone} ✉ {b.user?.email}<br />Worker <b>{b.worker?.name}</b> 📞 {b.worker?.phone} ✉ {b.worker?.email}</div>
          : <div className="contact">{role === 'user' ? 'Worker' : 'Customer'}: <b>{other?.name}</b>{other?.phone ? <> · 📞 {other.phone} · ✉ {other.email}</> : <span className="meta"> · contact shown after acceptance</span>}</div>}
        <div className="meta">📍 {b.address} · {b.issue}</div>
        {role === 'user' && b.otp && <div className="otp">Completion OTP<b>{b.otp}</b><small>Tell this to the worker only after the work is finished.</small></div>}
        {role === 'admin' && b.status === 'completed' && <div className="meta">✔ Completed and verified with customer OTP</div>}
        <div className="hist">{b.history.map((x) => `${label(x.status)} (${time(x)})${x.note ? ` – ${x.note}` : ''}`).join(' → ')}</div>
      </div>
      <div className="row">{actions}</div>
    </div>
  );
}

/* ---------- USER: find workers and book ---------- */
function Browse({ district, user, goLogin, goBookings }) {
  const [cats, setCats] = useState([]);
  const [f, setF] = useState({ category: '', q: '', sort: 'rating', minRating: '' });
  const [list, setList] = useState([]);
  const [book, setBook] = useState(null);
  const [rv, setRv] = useState(null);
  useEffect(() => { api('/categories').then(setCats); }, []);
  useEffect(() => {
    const t = setTimeout(() => api(`/workers?category=${f.category}&q=${encodeURIComponent(f.q)}&sort=${f.sort}&minRating=${f.minRating}&district=${district}`).then(setList), 250);
    return () => clearTimeout(t);
  }, [f, district]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <>
      <section className="hero"><div className="hero-in">
        <h1>Book a trusted worker in {district || 'Tamil Nadu'}</h1>
        <p>Plumbers, electricians, painters and more. Your request goes straight to the worker, and the work is closed only with your OTP.</p>
        <div className="searchbar"><input placeholder="Search by name, area or skill" value={f.q} onChange={set('q')} aria-label="Search" /></div>
        <div className="trust"><span>✔ Worker accepts your request</span><span>✔ Contact details after acceptance</span><span>✔ OTP-verified completion</span></div>
      </div></section>
      <div className="chips">
        <button className={'chip ' + (f.category === '' ? 'on' : '')} onClick={() => setF({ ...f, category: '' })}>All</button>
        {cats.map((c) => <button key={c._id} className={'chip ' + (f.category === c._id ? 'on' : '')} onClick={() => setF({ ...f, category: c._id })}>{ICON[c.name] || '🔧'} {c.name}</button>)}
      </div>
      <div className="filters" style={{ maxWidth: 520 }}>
        <select value={f.sort} onChange={set('sort')} aria-label="Sort"><option value="rating">Top rated</option><option value="price">Lowest price</option><option value="experience">Most experienced</option></select>
        <select value={f.minRating} onChange={set('minRating')} aria-label="Minimum rating"><option value="">Any rating</option><option value="3">3★ and up</option><option value="4">4★ and up</option></select>
      </div>
      {list.length === 0 && <p className="empty">No workers found{district && ` in ${district}`}. Change the district, category or search.</p>}
      <div className="cards">
        {list.map((w) => (
          <div className="card" key={w._id}>
            <div className="row" style={{ flexWrap: 'nowrap' }}>
              <div className="avatar">{ICON[w.category?.name] || '🔧'}</div>
              <div><h3>{w.name}</h3><div className="meta">{ICON[w.category?.name] || '🔧'} {w.category?.name}</div></div>
            </div>
            <div><span className="tag">{w.experience ?? 0} yrs experience</span><span className="tag">📍 {[w.area !== w.district && w.area, w.district].filter(Boolean).join(', ') || 'Local'}</span></div>
            <p className="meta">{w.description}</p>
            <div className="meta">{w.ratingCount ? <><Stars n={w.avgRating} /> {w.avgRating} ({w.ratingCount})</> : 'New · no reviews yet'}</div>
            <div className="cardfoot">
              <div className="price">₹{w.price}<small> / visit</small></div>
              <div className="row">
                <button className="btn alt" onClick={() => api(`/workers/${w._id}/reviews`).then((r) => setRv({ w, r }))}>Reviews</button>
                <button className="btn" onClick={() => (user ? setBook(w) : goLogin())}>Book now</button>
              </div>
            </div>
          </div>
        ))}
      </div>
      {rv && <Modal onClose={() => setRv(null)}><h3>Reviews: {rv.w.name}</h3>{rv.r.length === 0 && <p className="meta">No reviews yet.</p>}
        {rv.r.map((r) => <p key={r._id}><Stars n={r.rating} /> <b>{r.user?.name}</b>: {r.comment}</p>)}<button className="btn alt" onClick={() => setRv(null)}>Close</button></Modal>}
      {book && <BookForm w={book} onClose={() => setBook(null)} onDone={goBookings} />}
    </>
  );
}

function BookForm({ w, onClose, onDone }) {
  const [f, setF] = useState({ timeSlot: SLOTS[0] });
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    try { await api('/bookings', 'POST', { ...f, workerId: w._id }); onDone(); } catch (x) { setErr(x.message); }
  };
  return (
    <Modal onClose={onClose}><form onSubmit={submit}>
      <h3>Book {w.name} · ₹{w.price}</h3>
      <div className="grid2">
        <div><label>Preferred date</label><input type="date" required min={new Date().toLocaleDateString('en-CA')} onChange={set('date')} /></div>
        </div>
      <label>Time slot</label><div className="slots">{SLOTS.map((t) => <button type="button" key={t} className={'chip ' + (f.timeSlot === t ? 'on' : '')} onClick={() => setF({ ...f, timeSlot: t })}>{t}</button>)}</div>
      <label>Service address</label><input required onChange={set('address')} />
      <label>What needs fixing?</label><textarea required rows={3} onChange={set('issue')} />
      <Msg e={err} />
      <div className="row" style={{ marginTop: '.8rem' }}><button className="btn">Send request to {w.name}</button><button type="button" className="btn alt" onClick={onClose}>Close</button></div>
    </form></Modal>
  );
}

function UserBookings() {
  const [list, setList] = useState([]);
  const [err, setErr] = useState('');
  const [rev, setRev] = useState(null);
  const [f, setF, out] = useFilter(list);
  const load = () => api('/bookings').then(setList);
  useEffect(() => { load(); const t = setInterval(load, 10000); return () => clearInterval(t); }, []);
  const cancel = async (b) => {
    const note = prompt('Reason for cancelling?'); if (!note) return;
    try { await api(`/bookings/${b._id}/status`, 'PATCH', { status: 'cancelled', note }); load(); } catch (x) { setErr(x.message); }
  };
  const review = async (e) => {
    e.preventDefault();
    try { await api('/reviews', 'POST', { bookingId: rev._id, rating: +rev.rating, comment: rev.comment }); setRev(null); load(); } catch (x) { setErr(x.message); }
  };
  return (
    <>
      <h2>My bookings</h2><Msg e={err} />
      <FilterBar f={f} setF={setF} />
      {out.length === 0 && <p className="empty">No bookings found.</p>}
      {out.map((b) => (
        <BookingCard key={b._id} b={b} role="user" actions={<>
          {['pending', 'accepted', 'on_the_way'].includes(b.status) && <button className="btn bad" onClick={() => cancel(b)}>Cancel</button>}
          {b.status === 'completed' && !b.reviewed && <button className="btn" onClick={() => setRev({ ...b, rating: 5 })}>Rate worker</button>}
        </>} />
      ))}
      {rev && (
        <Modal onClose={() => setRev(null)}><form onSubmit={review}>
          <h3>Rate {rev.worker?.name}</h3>
          <label>Rating</label><select value={rev.rating} onChange={(e) => setRev({ ...rev, rating: e.target.value })}>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} stars</option>)}</select>
          <label>Feedback</label><textarea rows={3} onChange={(e) => setRev({ ...rev, comment: e.target.value })} />
          <div className="row" style={{ marginTop: '.8rem' }}><button className="btn">Submit</button><button type="button" className="btn alt" onClick={() => setRev(null)}>Cancel</button></div>
        </form></Modal>
      )}
    </>
  );
}

/* ---------- WORKER: accept, work, finish with OTP ---------- */
function FinishBox({ b, run }) {
  const [otp, setOtp] = useState('');
  return (
    <form className="row" onSubmit={(e) => { e.preventDefault(); run(() => api(`/bookings/${b._id}/complete`, 'POST', { otp }), 'Work completed and verified'); }}>
      <input className="otpin" placeholder="OTP" maxLength={4} inputMode="numeric" required value={otp} onChange={(e) => setOtp(e.target.value)} aria-label="Customer OTP" />
      <button className="btn">Finish with OTP</button>
    </form>
  );
}

function WorkerDash() {
  const [list, setList] = useState([]);
  const [msg, setMsg] = useState({});
  const [f, setF, out] = useFilter(list);
  const load = () => api('/bookings').then(setList);
  useEffect(() => { load(); const t = setInterval(load, 10000); return () => clearInterval(t); }, []);
  const run = async (fn, ok) => { try { await fn(); setMsg({ ok }); load(); } catch (x) { setMsg({ e: x.message }); } };
  const setStatus = (b, status) => {
    let note = '';
    if (status === 'rejected') { note = prompt('Reason for rejecting?'); if (!note) return; }
    run(() => api(`/bookings/${b._id}/status`, 'PATCH', { status, note }), 'Booking updated');
  };
  const count = (s) => list.filter((b) => b.status === s).length;
  const btn = (b, s, text, cls = '') => <button key={s} className={'btn ' + cls} onClick={() => setStatus(b, s)}>{text}</button>;
  return (
    <>
      <h2>Worker dashboard</h2>
      <div className="stats">
        <div className="stat"><b>{count('pending')}</b>New requests</div><div className="stat"><b>{count('accepted') + count('on_the_way') + count('working')}</b>Active jobs</div>
        <div className="stat"><b>{count('completed')}</b>Completed</div><div className="stat"><b>{list.length}</b>All bookings</div>
      </div>
      <Msg e={msg.e} ok={msg.ok} />
      <FilterBar f={f} setF={setF} />
      {out.length === 0 && <p className="empty">No bookings yet. New requests appear here and in your email.</p>}
      {out.map((b) => (
        <BookingCard key={b._id} b={b} role="worker" actions={<>
          {b.status === 'pending' && <>{btn(b, 'accepted', 'Accept')}{btn(b, 'rejected', 'Reject', 'bad')}</>}
          {b.status === 'accepted' && <>{btn(b, 'on_the_way', 'On the way', 'alt')}{btn(b, 'working', 'Start work')}</>}
          {b.status === 'on_the_way' && btn(b, 'working', 'Start work')}
          {b.status === 'working' && <FinishBox b={b} run={run} />}
        </>} />
      ))}
    </>
  );
}

/* ---------- ADMIN: monitor everything, manage workers ---------- */
const EMPTY = { name: '', email: '', phone: '', password: '', category: '', district: '', area: '', experience: '', price: '', description: '' };

function Admin() {
  const [tab, setTab] = useState('dash');
  const [ov, setOv] = useState(null);
  const [workers, setWorkers] = useState([]);
  const [cats, setCats] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [f, setF] = useState(EMPTY);
  const [editId, setEditId] = useState(null);
  const [catName, setCatName] = useState('');
  const [msg, setMsg] = useState({});
  const [bf, setBf, out] = useFilter(bookings);
  const load = async () => {
    if (document.hidden) return;
    const [o, w, c, b] = await Promise.all(['/admin/overview', '/admin/workers', '/categories', '/bookings'].map((p) => api(p)));
    setOv(o); setWorkers(w); setCats(c); setBookings(b);
  };
  useEffect(() => { load(); const t = setInterval(load, 15000); return () => clearInterval(t); }, []);
  const run = async (fn, ok) => { try { await fn(); setMsg({ ok }); await load(); return true; } catch (x) { setMsg({ e: x.message }); return false; } };
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async (e) => {
    e.preventDefault();
    const body = { ...f, price: +f.price, experience: f.experience === '' ? undefined : +f.experience };
    if (await run(() => (editId ? api('/admin/workers/' + editId, 'PUT', body) : api('/admin/workers', 'POST', body)), editId ? 'Worker updated' : 'Worker created')) { setF(EMPTY); setEditId(null); }
  };
  const cancel = (b) => { const note = prompt('Reason for cancelling?'); if (note) run(() => api(`/bookings/${b._id}/status`, 'PATCH', { status: 'cancelled', note }), 'Booking cancelled'); };
  if (!ov) return null;
  const feed = bookings.flatMap((b) => b.history.map((h) => ({ ...h, ref: b.reference, w: b.worker?.name, u: b.user?.name })))
    .sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 25);
  const S = ov.byStatus;
  return (
    <div className="adm">
      <aside>{[['dash', '📊  Live dashboard'], ['bookings', '📅  All bookings'], ['workers', '🧰  Workers'], ['categories', '🗂  Categories'], ['users', '👥  Customers']].map(([k, t]) =>
        <button key={k} className={tab === k ? 'on' : ''} onClick={() => { setTab(k); setMsg({}); }}>{t}</button>)}</aside>
      <div>
        <h2>Admin panel</h2><Msg e={msg.e} ok={msg.ok} />
        {tab === 'dash' && <>
          <div className="stats">
            <div className="stat"><b>{ov.workers}</b>Workers</div><div className="stat"><b>{ov.users.length}</b>Customers</div>
            <div className="stat"><b>{ov.bookings}</b>Bookings</div><div className="stat"><b>{S.pending || 0}</b>Waiting for worker</div>
            <div className="stat"><b>{(S.accepted || 0) + (S.on_the_way || 0) + (S.working || 0)}</b>In progress</div><div className="stat"><b>{S.completed || 0}</b>Completed</div>
          </div>
          <div className="panel"><h3>Live activity</h3><div className="feed">
            {feed.length === 0 && <p className="meta">No activity yet.</p>}
            {feed.map((h, i) => <div key={i}><b>{h.ref}</b> · {label(h.status)} · {h.u} ↔ {h.w} <span className="meta">· {new Date(h.at).toLocaleString()}{h.note ? ` · ${h.note}` : ''}</span></div>)}
          </div></div>
        </>}
        {tab === 'bookings' && <>
          <FilterBar f={bf} setF={setBf} admin workers={workers} cats={cats} />
          {bookings.length > 0 && <button className="btn bad" onClick={() => prompt(`Type DELETE to remove all ${bookings.length} bookings and their reviews`) === 'DELETE' && run(() => api('/admin/bookings', 'DELETE', { confirm: 'DELETE' }), 'All bookings deleted')}>Delete all bookings</button>}
          {out.length === 0 && <p className="empty">No bookings match.</p>}
          {out.map((b) => <BookingCard key={b._id} b={b} role="admin" actions={<>{['pending', 'accepted', 'on_the_way'].includes(b.status) && <button className="btn alt" onClick={() => cancel(b)}>Cancel</button>}
            <button className="btn bad" onClick={() => confirm(`Delete booking ${b.reference}?`) && run(() => api('/admin/bookings/' + b._id, 'DELETE'), 'Booking deleted')}>Delete</button></>} />)}
        </>}
        {tab === 'workers' && <>
          <form className="panel" onSubmit={save}>
            <h3>{editId ? 'Edit worker' : 'Create worker account'}</h3>
            <div className="grid2">
              <div><label>Name</label><input required value={f.name} onChange={set('name')} /></div>
              <div><label>Email (worker logs in with this)</label><input type="email" required value={f.email} onChange={set('email')} /></div>
              <div><label>Mobile number</label><input required value={f.phone || ''} onChange={set('phone')} /></div>
              <div><label>{editId ? 'New password (optional)' : 'Password'}</label><input type="password" minLength={6} required={!editId} value={f.password || ''} onChange={set('password')} /></div>
              <div><label>Category</label><select required value={f.category} onChange={set('category')}><option value="" disabled>Choose</option>{cats.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}</select></div>
              <div><label>Charge per visit (₹)</label><input type="number" min="0" required value={f.price} onChange={set('price')} /></div>
              <div><label>Experience (years)</label><input type="number" min="0" value={f.experience ?? ''} onChange={set('experience')} /></div>
              <div><label>District</label><select required value={f.district || ''} onChange={set('district')}><option value="" disabled>Choose</option>{DISTRICTS.map((d) => <option key={d}>{d}</option>)}</select></div>
              <div><label>Service area</label><input value={f.area || ''} onChange={set('area')} /></div>
            </div>
            <label>About the worker</label><textarea rows={2} value={f.description || ''} onChange={set('description')} />
            <div className="row" style={{ marginTop: '.8rem' }}><button className="btn">{editId ? 'Save changes' : 'Create worker'}</button>
              {editId && <button type="button" className="btn alt" onClick={() => { setEditId(null); setF(EMPTY); }}>Cancel edit</button>}</div>
          </form>
          {workers.map((w) => (
            <div className="item" key={w._id}>
              <div><h3>{w.name} {w.active === false && <span className="tag off">Inactive</span>}</h3>
                <div className="meta">{ICON[w.category?.name]} {w.category?.name} · 📞 {w.phone} · ✉ {w.email} · {w.district || '⚠ No district: edit to set'} · {w.area} · {bookings.filter((b) => b.worker?._id === w._id).length} jobs · ₹{w.price} · {w.ratingCount ? `${w.avgRating}★` : 'no reviews'}</div></div>
              <div className="row">
                <button className="btn alt" onClick={() => { setBf({ ...bf, worker: w._id }); setTab('bookings'); }}>View jobs</button>
                <button className="btn alt" onClick={() => { setEditId(w._id); setF({ ...EMPTY, ...w, password: '', category: w.category?._id || '' }); window.scrollTo(0, 0); }}>Edit</button>
                <button className="btn alt" onClick={() => run(() => api(`/admin/workers/${w._id}/active`, 'PATCH', { active: w.active === false }), 'Updated')}>{w.active === false ? 'Activate' : 'Deactivate'}</button>
                <button className="btn bad" onClick={() => confirm(`Delete ${w.name} and all their bookings and reviews? This cannot be undone.`) && run(() => api('/admin/workers/' + w._id, 'DELETE'), 'Worker deleted')}>Delete</button>
              </div>
            </div>
          ))}
        </>}
        {tab === 'categories' && <>
          <form className="panel row" onSubmit={async (e) => { e.preventDefault(); if (await run(() => api('/admin/categories', 'POST', { name: catName }), 'Category added')) setCatName(''); }}>
            <input placeholder="New category name" required value={catName} onChange={(e) => setCatName(e.target.value)} /><button className="btn">Add category</button></form>
          {cats.map((c) => <div className="item" key={c._id}><span>{ICON[c.name] || '🔧'} {c.name}</span><button className="btn bad" onClick={() => run(() => api('/admin/categories/' + c._id, 'DELETE'), 'Category deleted')}>Delete</button></div>)}
        </>}
        {tab === 'users' && <>
          {ov.users.length === 0 && <p className="empty">No customers yet.</p>}
          {ov.users.map((u) => <div className="item" key={u._id}><span><b>{u.name}</b> · 📞 {u.phone || '-'} · ✉ {u.email}</span><span className="meta">Joined {fmt(u.createdAt)}</span></div>)}
        </>}
      </div>
    </div>
  );
}
