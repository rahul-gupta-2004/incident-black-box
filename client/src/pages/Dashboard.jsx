import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api';
import {
  Badge, Empty, ErrorBox, Field, Loading, PanelHead,
  formatClock, formatTime, timeAgo, useAsync,
} from '../components/ui';

export default function Dashboard() {
  const { loading, error, data, reload } = useAsync(() => api.dashboard());
  const services = useAsync(() => api.services());
  const navigate = useNavigate();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ title: '', service: '', severity: 'high' });
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSeed() {
    setBusy(true);
    try {
      await api.seed();
      reload();
      services.reload();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleCreate(e) {
    e.preventDefault();
    setFormError('');
    if (!form.title.trim()) return setFormError('Incident title is required.');
    if (!form.service) return setFormError('Pick the affected service.');
    setBusy(true);
    try {
      const incident = await api.createIncident(form);
      navigate(`/incidents/${incident.id}`);
    } catch (err) {
      setFormError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <Loading label="Loading incident overview…" />;
  if (error) return <ErrorBox message={error} onRetry={reload} />;

  const { counts, openIncidents, recentChanges, store } = data;

  const stats = [
    { label: 'Critical', value: counts.criticalIncidents, note: 'needs action now', tone: 'danger' },
    { label: 'Open incidents', value: counts.openIncidents, note: 'unresolved total', tone: '' },
    { label: 'Services at risk', value: counts.servicesAtRisk, note: 'degraded or down', tone: 'warn' },
    { label: 'Changes / 24h', value: counts.changesLast24h, note: 'deploys, config, alerts', tone: '' },
  ];

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <p className="crumb mono">console / overview</p>
          <h1>Incident overview</h1>
          <p className="lede">
            What changed before it broke, who owns the affected service, and what to
            roll back first.
          </p>
        </div>
        <div className="head-actions">
          <button className="btn" onClick={handleSeed} disabled={busy}>
            Reset demo data
          </button>
          <button className="btn btn-primary" onClick={() => setShowForm((v) => !v)}>
            {showForm ? 'Close form' : 'New incident'}
          </button>
        </div>
      </div>

      {store === 'memory-demo' && (
        <div className="notice">
          <span className="notice-tag mono">demo mode</span>
          <p>
            No MongoDB URI is configured, so data lives in server memory and resets on
            restart. Set <code>MONGODB_URI</code> for persistence.
          </p>
        </div>
      )}

      {showForm && (
        <form className="panel form-panel" onSubmit={handleCreate}>
          <PanelHead title="Open an incident" sub="It opens straight into the investigation view." />
          <div className="form-grid">
            <Field label="Incident title">
              <input
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Checkout payments failing"
              />
            </Field>
            <Field label="Affected service">
              <select
                value={form.service}
                onChange={(e) => setForm({ ...form, service: e.target.value })}
              >
                <option value="">Select a service</option>
                {(services.data || []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} (owner: {s.owner})
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Severity">
              <select
                value={form.severity}
                onChange={(e) => setForm({ ...form, severity: e.target.value })}
              >
                {['critical', 'high', 'medium', 'low'].map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </Field>
            <div className="form-submit">
              <button className="btn btn-primary" disabled={busy}>
                {busy ? 'Creating…' : 'Create and investigate'}
              </button>
            </div>
          </div>
          {formError && <p className="form-error">{formError}</p>}
        </form>
      )}

      <section className="stat-strip" aria-label="Incident counts">
        {stats.map((s) => (
          <div key={s.label} className={`stat ${s.tone}`}>
            <span className="stat-label">{s.label}</span>
            <span className="stat-value mono">{String(s.value).padStart(2, '0')}</span>
            <span className="stat-note">{s.note}</span>
          </div>
        ))}
      </section>

      <section className="panel">
        <PanelHead
          title="Open incidents"
          sub="Sorted by severity. Open one to see the evidence."
          right={<span className="count mono">{openIncidents.length} open</span>}
        />
        {openIncidents.length === 0 ? (
          <Empty message="No open incidents. Production is quiet." />
        ) : (
          <div className="table-wrap">
            <table className="table incident-table">
              <thead>
                <tr>
                  <th>Severity</th>
                  <th>Incident</th>
                  <th>Service</th>
                  <th>Owner</th>
                  <th>Started</th>
                  <th>Status</th>
                  <th aria-label="Open" />
                </tr>
              </thead>
              <tbody>
                {openIncidents.map((incident) => (
                  <tr key={incident.id} className={`sev-${incident.severity}`}>
                    <td><Badge value={incident.severity} /></td>
                    <td className="cell-main">
                      <Link to={`/incidents/${incident.id}`}>{incident.title}</Link>
                    </td>
                    <td className="mono">{incident.serviceName}</td>
                    <td>{incident.serviceOwner}</td>
                    <td className="mono nowrap" title={formatTime(incident.startedAt)}>
                      {timeAgo(incident.startedAt)}
                    </td>
                    <td><Badge value={incident.status} /></td>
                    <td className="cell-arrow">
                      <Link to={`/incidents/${incident.id}`} aria-label={`Open ${incident.title}`}>→</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="panel">
        <PanelHead
          title="Recent changes"
          sub="Latest entries from the change log."
          right={<Link className="text-link" to="/changes">Full change log →</Link>}
        />
        {recentChanges.length === 0 ? (
          <Empty message="No changes recorded yet. Add one from the change log." />
        ) : (
          <ol className="log">
            {recentChanges.map((change) => (
              <li key={change.id} className="log-row">
                <span className="log-time mono">{formatClock(change.occurredAt)}</span>
                <Badge value={change.type} />
                <span className="log-main">
                  <strong>{change.title}</strong>
                  <span className="muted">
                    {' '}on <span className="mono">{change.serviceName}</span> · {change.actor} ·{' '}
                    {timeAgo(change.occurredAt)}
                  </span>
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
