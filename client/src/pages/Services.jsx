import { useState } from 'react';
import { api } from '../api';
import { Badge, Empty, ErrorBox, Field, Loading, PanelHead, useAsync } from '../components/ui';

export default function Services() {
  const { loading, error, data, reload } = useAsync(() => api.services());
  const [form, setForm] = useState({
    name: '',
    owner: '',
    backupOwner: '',
    health: 'healthy',
    dependencies: [],
  });
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  function toggleDependency(id) {
    setForm((f) => ({
      ...f,
      dependencies: f.dependencies.includes(id)
        ? f.dependencies.filter((d) => d !== id)
        : [...f.dependencies, id],
    }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setFormError('');
    if (!form.name.trim()) return setFormError('Service name is required.');
    if (!form.owner.trim()) return setFormError('Owner is required. Every service needs an owner.');
    setBusy(true);
    try {
      await api.createService(form);
      setForm({ name: '', owner: '', backupOwner: '', health: 'healthy', dependencies: [] });
      reload();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <Loading label="Loading services…" />;
  if (error) return <ErrorBox message={error} onRetry={reload} />;

  const atRisk = data.filter((s) => s.health !== 'healthy').length;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <p className="crumb mono">console / services</p>
          <h1>Services and owners</h1>
          <p className="lede">When something breaks, the first question is who owns it.</p>
        </div>
        <span className="count mono">{data.length} services · {atRisk} at risk</span>
      </div>

      <div className="two-col">
        <section className="panel">
          <PanelHead title="Service registry" sub="Health, ownership and dependencies." />
          {data.length === 0 ? (
            <Empty message="No services yet. Add the first one using the form." />
          ) : (
            <div className="table-wrap">
              <table className="table service-table">
                <thead>
                  <tr>
                    <th>Service</th>
                    <th>Health</th>
                    <th>Owner</th>
                    <th>Depends on</th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((service) => (
                    <tr key={service.id}>
                      <td className="cell-main mono">{service.name}</td>
                      <td>
                        <span className="health-cell">
                          <span className={`dot dot-${service.health}`} />
                          <Badge value={service.health} />
                        </span>
                      </td>
                      <td>
                        {service.owner}
                        {service.backupOwner && (
                          <span className="muted"> / backup {service.backupOwner}</span>
                        )}
                      </td>
                      <td>
                        {service.dependencyNames?.length ? (
                          <span className="dep-list">
                            {service.dependencyNames.map((name) => (
                              <span key={name} className="dep mono">{name}</span>
                            ))}
                          </span>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <form className="panel form-stack sticky" onSubmit={handleSubmit}>
          <PanelHead title="Add a service" sub="Name and owner are required." />
          <Field label="Service name">
            <input
              className="mono-input"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="checkout-api"
            />
          </Field>
          <div className="form-row">
            <Field label="Owner">
              <input
                value={form.owner}
                onChange={(e) => setForm({ ...form, owner: e.target.value })}
                placeholder="Rahul"
              />
            </Field>
            <Field label="Backup owner">
              <input
                value={form.backupOwner}
                onChange={(e) => setForm({ ...form, backupOwner: e.target.value })}
                placeholder="Amogh"
              />
            </Field>
          </div>
          <Field label="Health">
            <select
              value={form.health}
              onChange={(e) => setForm({ ...form, health: e.target.value })}
            >
              {['healthy', 'degraded', 'down'].map((h) => (
                <option key={h} value={h}>{h}</option>
              ))}
            </select>
          </Field>
          <Field label="Dependencies" hint="Services this one needs in order to work.">
            <div className="check-list">
              {data.map((s) => (
                <label key={s.id} className="check-item">
                  <input
                    type="checkbox"
                    checked={form.dependencies.includes(s.id)}
                    onChange={() => toggleDependency(s.id)}
                  />
                  <span className="mono">{s.name}</span>
                </label>
              ))}
              {data.length === 0 && <span className="muted">No existing services to depend on.</span>}
            </div>
          </Field>
          {formError && <p className="form-error">{formError}</p>}
          <button className="btn btn-primary" disabled={busy}>
            {busy ? 'Adding…' : 'Add service'}
          </button>
        </form>
      </div>
    </div>
  );
}
