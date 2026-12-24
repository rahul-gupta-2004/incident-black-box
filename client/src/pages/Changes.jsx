import { useState } from 'react';
import { api } from '../api';
import {
  Badge, Empty, ErrorBox, Field, Loading, PanelHead,
  formatClock, formatTime, useAsync,
} from '../components/ui';

function localInputValue(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

export default function Changes() {
  const changes = useAsync(() => api.changes());
  const services = useAsync(() => api.services());
  const [form, setForm] = useState({
    service: '',
    type: 'deployment',
    title: '',
    description: '',
    actor: '',
    occurredAt: localInputValue(new Date()),
    rollbackStep: '',
  });
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setFormError('');
    if (!form.service) return setFormError('Pick the service that changed.');
    if (!form.title.trim()) return setFormError('Change title is required.');
    if (!form.actor.trim()) return setFormError('Actor is required. Who made this change?');
    if (!form.occurredAt) return setFormError('Change time is required.');
    setBusy(true);
    try {
      await api.createChange({
        ...form,
        occurredAt: new Date(form.occurredAt).toISOString(),
      });
      setForm({ ...form, title: '', description: '', rollbackStep: '' });
      changes.reload();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (changes.loading || services.loading) return <Loading label="Loading change log…" />;
  if (changes.error) return <ErrorBox message={changes.error} onRetry={changes.reload} />;
  if (services.error) return <ErrorBox message={services.error} onRetry={services.reload} />;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <p className="crumb mono">console / change log</p>
          <h1>Change log</h1>
          <p className="lede">
            Deployments, config changes, feature flags and alerts — each with a rollback step.
          </p>
        </div>
        <span className="count mono">{changes.data.length} entries</span>
      </div>

      <div className="two-col">
        <section className="panel">
          <PanelHead title="Recorded changes" sub="Newest first. This is the evidence incidents are checked against." />
          {changes.data.length === 0 ? (
            <Empty message="No changes recorded yet." />
          ) : (
            <ol className="evidence">
              {changes.data.map((change) => (
                <li key={change.id} className="evidence-row">
                  <div className="evidence-time">
                    <span className="mono">{formatClock(change.occurredAt)}</span>
                    <small>{formatTime(change.occurredAt)}</small>
                  </div>
                  <div className="evidence-body">
                    <div className="evidence-title">
                      <Badge value={change.type} />
                      <strong>{change.title}</strong>
                    </div>
                    <p className="evidence-meta">
                      <span className="mono">{change.serviceName}</span> · by {change.actor}
                    </p>
                    {change.description && <p className="evidence-desc">{change.description}</p>}
                    <p className="evidence-rollback">
                      <span className="mono">rollback</span>
                      {change.rollbackStep || <em>none recorded</em>}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>

        <form className="panel form-stack sticky" onSubmit={handleSubmit}>
          <PanelHead title="Record a change" sub="Log it before the next incident, not during." />
          <div className="form-row">
            <Field label="Service">
              <select
                value={form.service}
                onChange={(e) => setForm({ ...form, service: e.target.value })}
              >
                <option value="">Select a service</option>
                {services.data.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </Field>
            <Field label="Type">
              <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                <option value="deployment">deployment</option>
                <option value="config">config change</option>
                <option value="feature-flag">feature flag</option>
                <option value="alert">alert</option>
              </select>
            </Field>
          </div>
          <Field label="Title">
            <input
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="checkout-api v2.4.1 deployed"
            />
          </Field>
          <Field label="Description">
            <textarea
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="What exactly changed?"
              rows={3}
            />
          </Field>
          <div className="form-row">
            <Field label="Actor">
              <input
                value={form.actor}
                onChange={(e) => setForm({ ...form, actor: e.target.value })}
                placeholder="Rahul"
              />
            </Field>
            <Field label="Occurred at">
              <input
                type="datetime-local"
                value={form.occurredAt}
                onChange={(e) => setForm({ ...form, occurredAt: e.target.value })}
              />
            </Field>
          </div>
          <Field label="Rollback step" hint="How do we undo this change fast?">
            <input
              value={form.rollbackStep}
              onChange={(e) => setForm({ ...form, rollbackStep: e.target.value })}
              placeholder="Redeploy checkout-api v2.4.0"
            />
          </Field>
          {formError && <p className="form-error">{formError}</p>}
          <button className="btn btn-primary" disabled={busy}>
            {busy ? 'Saving…' : 'Record change'}
          </button>
        </form>
      </div>
    </div>
  );
}
