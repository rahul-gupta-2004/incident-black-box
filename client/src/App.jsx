import { useEffect, useState } from 'react';
import { NavLink, Route, Routes } from 'react-router-dom';
import Dashboard from './pages/Dashboard';
import Services from './pages/Services';
import Changes from './pages/Changes';
import IncidentDetail from './pages/IncidentDetail';
import { api } from './api';

function Icon({ d }) {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {d.map((p) => <path key={p} d={p} />)}
    </svg>
  );
}

const NAV = [
  { to: '/', end: true, label: 'Overview', hint: 'Open incidents', icon: ['M4 5h16', 'M4 12h16', 'M4 19h10'] },
  { to: '/services', label: 'Services', hint: 'Owners & health', icon: ['M4 5h16v5H4z', 'M4 14h16v5H4z', 'M7.5 7.5h.01', 'M7.5 16.5h.01'] },
  { to: '/changes', label: 'Change log', hint: 'Deploys & alerts', icon: ['M6 3v7a4 4 0 0 0 4 4h7', 'M14 11l3 3-3 3', 'M6 21v-5'] },
];

export default function App() {
  const [health, setHealth] = useState(null);

  useEffect(() => {
    let cancelled = false;
    api.health()
      .then((h) => { if (!cancelled) setHealth(h); })
      .catch(() => { if (!cancelled) setHealth({ status: 'offline' }); });
    return () => { cancelled = true; };
  }, []);

  const online = health && health.status === 'ok';

  return (
    <div className="shell">
      <aside className="rail">
        <NavLink to="/" className="brand">
          <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
          <span className="brand-text">
            <strong>Incident Black Box</strong>
            <small>flight recorder for production</small>
          </span>
        </NavLink>

        <p className="rail-label">Console</p>
        <nav className="nav">
          {NAV.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end}
              className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
              <Icon d={item.icon} />
              <span className="nav-text">
                <span>{item.label}</span>
                <small>{item.hint}</small>
              </span>
            </NavLink>
          ))}
        </nav>

        <div className="rail-foot">
          <p className="rail-label">System</p>
          <div className="sys-row">
            <span className={`dot ${online ? 'dot-ok' : 'dot-bad'}`} />
            <span>{health === null ? 'Checking API…' : online ? 'API connected' : 'API offline'}</span>
          </div>
          <div className="sys-row mono">
            <span className="sys-key">store</span>
            <span>{health?.store || '—'}</span>
          </div>
          <p className="rail-note">
            Ranking is a transparent heuristic, not a root-cause proof. Demo data only.
          </p>
        </div>
      </aside>

      <main className="main">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/services" element={<Services />} />
          <Route path="/changes" element={<Changes />} />
          <Route path="/incidents/:id" element={<IncidentDetail />} />
        </Routes>
        <footer className="footer">
          <span>Incident Black Box</span>
          <span className="mono">what changed · who owns it · what to roll back</span>
        </footer>
      </main>
    </div>
  );
}
