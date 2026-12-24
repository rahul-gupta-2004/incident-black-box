import { useEffect, useState } from 'react';

export function useAsync(loader, deps = []) {
  const [state, setState] = useState({ loading: true, error: '', data: null });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState((s) => ({ ...s, loading: true, error: '' }));
    loader()
      .then((data) => {
        if (!cancelled) setState({ loading: false, error: '', data });
      })
      .catch((err) => {
        if (!cancelled)
          setState({ loading: false, error: err.message || 'Failed to load', data: null });
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, reloadKey]);

  return { ...state, reload: () => setReloadKey((k) => k + 1) };
}

export function Loading({ label = 'Loading…' }) {
  return (
    <div className="state-box" role="status">
      <span className="state-tag mono">loading</span>
      <p>{label}</p>
    </div>
  );
}

export function ErrorBox({ message, onRetry }) {
  return (
    <div className="state-box error" role="alert">
      <span className="state-tag mono">error</span>
      <strong>Could not load this view.</strong>
      <p>{message}</p>
      <p className="muted">Check that the API server is running on port 5000, then retry.</p>
      {onRetry && (
        <button className="btn" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}

export function Empty({ message }) {
  return (
    <div className="empty">
      <span className="state-tag mono">empty</span>
      <p>{message}</p>
    </div>
  );
}

export function Badge({ value }) {
  return <span className={`badge badge-${String(value).replace(/\s+/g, '-')}`}>{value}</span>;
}

export function PanelHead({ title, sub, right }) {
  return (
    <div className="panel-head">
      <div>
        <h2>{title}</h2>
        {sub && <p className="panel-sub">{sub}</p>}
      </div>
      {right}
    </div>
  );
}

export function formatTime(value) {
  if (!value) return '—';
  return new Date(value).toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatClock(value) {
  if (!value) return '—';
  return new Date(value).toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function timeAgo(value) {
  const mins = Math.round((Date.now() - new Date(value).getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ${mins % 60}m ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export function Field({ label, children, hint }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small className="muted">{hint}</small>}
    </label>
  );
}
