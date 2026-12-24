import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api';
import {
  Badge, Empty, ErrorBox, Loading, PanelHead,
  formatClock, formatTime, timeAgo, useAsync,
} from '../components/ui';

export default function IncidentDetail() {
  const { id } = useParams();
  const { loading, error, data, reload } = useAsync(() => api.investigation(id), [id]);
  const [checklist, setChecklist] = useState([]);
  const [resolutionNote, setResolutionNote] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (data?.incident?.checklist) setChecklist(data.incident.checklist);
  }, [data]);

  if (loading) return <Loading label="Building investigation…" />;
  if (error) return <ErrorBox message={error} onRetry={reload} />;

  const { incident, affectedService, timeline, rankedChanges, mostSuspicious, blastRadius, postmortem } =
    data;
  const resolved = incident.status === 'resolved';
  const doneCount = checklist.filter((i) => i.done).length;

  async function toggleChecklist(index) {
    const next = checklist.map((item, i) =>
      i === index ? { ...item, done: !item.done } : item
    );
    setChecklist(next);
    setBusy(true);
    try {
      await api.updateChecklist(id, next.map(({ label, done }) => ({ label, done })));
      setMessage('Checklist saved on the server.');
    } catch (err) {
      setMessage(err.message);
      setChecklist(checklist);
    } finally {
      setBusy(false);
    }
  }

  async function handleResolve(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.resolveIncident(id, resolutionNote);
      setMessage('Incident resolved.');
      reload();
    } catch (err) {
      setMessage(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function copyPostmortem() {
    try {
      await navigator.clipboard.writeText(postmortem);
      setMessage('Postmortem draft copied to clipboard.');
    } catch {
      setMessage('Copy failed. Select the text and copy it manually.');
    }
  }

  return (
    <div className="page">
      <Link to="/" className="back-link mono">← overview</Link>

      <div className="page-head incident-head">
        <div>
          <p className="crumb mono">console / investigation</p>
          <h1>{incident.title}</h1>
          <p className="lede">
            <span className="mono">{affectedService.name}</span> · owner {affectedService.owner}
            {affectedService.backupOwner ? ` · backup ${affectedService.backupOwner}` : ''}
          </p>
        </div>
        <div className="row-badges">
          <Badge value={incident.severity} />
          <Badge value={incident.status} />
          <Badge value={affectedService.health} />
        </div>
      </div>

      <dl className="meta-strip">
        <div>
          <dt>Started</dt>
          <dd className="mono">{formatTime(incident.startedAt)} ({timeAgo(incident.startedAt)})</dd>
        </div>
        <div>
          <dt>Affected service</dt>
          <dd className="mono">{affectedService.name}</dd>
        </div>
        <div>
          <dt>Owner</dt>
          <dd>{affectedService.owner}</dd>
        </div>
        <div>
          <dt>Window checked</dt>
          <dd className="mono">6h before start</dd>
        </div>
        <div>
          <dt>Changes in window</dt>
          <dd className="mono">{timeline.length}</dd>
        </div>
      </dl>

      {message && (
        <div className="notice">
          <span className="notice-tag mono">note</span>
          <p>{message}</p>
        </div>
      )}
      {resolved && (
        <div className="notice success">
          <span className="notice-tag mono">resolved</span>
          <p>
            {incident.resolvedAt ? formatTime(incident.resolvedAt) : ''}
            {incident.resolutionNote ? ` — ${incident.resolutionNote}` : ''}
          </p>
        </div>
      )}

      {mostSuspicious ? (
        <section className="panel suspect">
          <div className="suspect-grid">
            <div className="suspect-main">
              <p className="eyebrow mono">most suspicious change — check this first</p>
              <h2>{mostSuspicious.title}</h2>
              <p className="evidence-meta">
                <span className="mono">{mostSuspicious.serviceName}</span> · by{' '}
                {mostSuspicious.actor} · {mostSuspicious.minutesBeforeIncident} min before
                the incident
              </p>
              <ul className="reason-list">
                {mostSuspicious.reasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
              {mostSuspicious.rollbackStep && (
                <p className="rollback-first">
                  <span className="mono">roll back first</span>
                  {mostSuspicious.rollbackStep}
                </p>
              )}
            </div>
            <div className="score-block">
              <span className="score-label mono">suspicion score</span>
              <span className="score-value mono">{mostSuspicious.score}</span>
              <span className="score-bar" aria-hidden="true">
                <i style={{ width: `${Math.min(100, mostSuspicious.score)}%` }} />
              </span>
              <span className="score-note">out of 100, explainable points</span>
            </div>
          </div>
        </section>
      ) : (
        <section className="panel">
          <PanelHead title="Most suspicious change" />
          <Empty message="No changes were recorded for this service or its dependencies in the 6 hours before the incident." />
        </section>
      )}

      <div className="two-col wide-left">
        <section className="panel">
          <PanelHead
            title="Evidence timeline"
            sub="Changes on the affected service and its dependencies, 6 hours before the incident."
          />
          {timeline.length === 0 ? (
            <Empty message="Nothing changed in the investigation window." />
          ) : (
            <ol className="evidence">
              {timeline.map((change) => (
                <li key={change.id} className="evidence-row">
                  <div className="evidence-time">
                    <span className="mono">{formatClock(change.occurredAt)}</span>
                    <small>{change.minutesBeforeIncident} min before</small>
                  </div>
                  <div className="evidence-body">
                    <div className="evidence-title">
                      <Badge value={change.type} />
                      <strong>{change.title}</strong>
                      <span className="score-chip mono">{change.score}</span>
                    </div>
                    <p className="evidence-meta">
                      <span className="mono">{change.serviceName}</span> · {change.actor}
                    </p>
                    {change.description && <p className="evidence-desc">{change.description}</p>}
                  </div>
                </li>
              ))}
              <li className="evidence-row incident-marker">
                <div className="evidence-time">
                  <span className="mono">{formatClock(incident.startedAt)}</span>
                  <small>incident start</small>
                </div>
                <div className="evidence-body">
                  <div className="evidence-title">
                    <Badge value={incident.severity} />
                    <strong>{incident.title}</strong>
                  </div>
                </div>
              </li>
            </ol>
          )}

          <h3 className="sub-head">Ranking with reasons</h3>
          {rankedChanges.length === 0 ? (
            <Empty message="No ranked changes." />
          ) : (
            <div className="table-wrap">
              <table className="table rank-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Change</th>
                    <th>Why it ranks here</th>
                    <th className="num">Score</th>
                  </tr>
                </thead>
                <tbody>
                  {rankedChanges.map((change, i) => (
                    <tr key={change.id}>
                      <td className="mono">{i + 1}</td>
                      <td className="cell-main">{change.title}</td>
                      <td className="muted">{change.reasons.join(' · ')}</td>
                      <td className="num">
                        <span className="score-chip mono">{change.score}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <div className="stack">
          <section className="panel">
            <PanelHead title="Blast radius" sub="Who else is in the path of this failure." />
            <ul className="blast-list">
              {blastRadius.map((service) => (
                <li key={`${service.id}-${service.relation}`} className="blast-row">
                  <span className={`dot dot-${service.health}`} />
                  <span className="blast-main">
                    <span className="mono">{service.name}</span>
                    <small>{service.relation} · owner {service.owner}</small>
                  </span>
                  <Badge value={service.health} />
                </li>
              ))}
            </ul>
          </section>

          <section className="panel">
            <PanelHead
              title="Rollback checklist"
              right={<span className="count mono">{doneCount}/{checklist.length} done</span>}
            />
            {checklist.length === 0 ? (
              <Empty message="No checklist items on this incident." />
            ) : (
              <div className="check-list">
                {checklist.map((item, i) => (
                  <label key={`${item.label}-${i}`} className="check-item big">
                    <input
                      type="checkbox"
                      checked={item.done}
                      disabled={busy}
                      onChange={() => toggleChecklist(i)}
                    />
                    <span className={item.done ? 'done-text' : ''}>{item.label}</span>
                  </label>
                ))}
              </div>
            )}
            <p className="panel-foot">Ticks save to the server immediately and survive refresh.</p>
          </section>

          {!resolved && (
            <form className="panel form-stack" onSubmit={handleResolve}>
              <PanelHead title="Resolve incident" sub="Record what actually fixed it." />
              <textarea
                value={resolutionNote}
                onChange={(e) => setResolutionNote(e.target.value)}
                placeholder="Example: rolled back to v2.4.0 and payments recovered."
                rows={3}
              />
              <button className="btn btn-primary" disabled={busy}>
                {busy ? 'Saving…' : 'Mark resolved'}
              </button>
            </form>
          )}
        </div>
      </div>

      <section className="panel">
        <PanelHead
          title="Postmortem draft"
          sub="Generated from the incident, timeline and completed rollback steps."
          right={<button className="btn" onClick={copyPostmortem}>Copy draft</button>}
        />
        <pre className="postmortem">{postmortem}</pre>
      </section>
    </div>
  );
}
