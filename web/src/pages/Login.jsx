import { useState } from 'react';
import { api } from '../api.js';

export default function Login({ onAuthed, onSwitch }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      onAuthed(await api.login(username.trim(), password));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-wrap">
      <form className="auth-card" onSubmit={submit}>
        <div className="auth-logo">
          <span className="dot" />
          <h1>IPL Team Updates</h1>
        </div>
        <p className="sub">Log in to follow your teams and get live updates.</p>

        {error && <div className="error">{error}</div>}

        <div className="field">
          <label htmlFor="u">Username</label>
          <input
            id="u"
            value={username}
            autoComplete="username"
            onChange={(e) => setUsername(e.target.value)}
            placeholder="e.g. rohit_fan"
            required
          />
        </div>
        <div className="field">
          <label htmlFor="p">Password</label>
          <input
            id="p"
            type="password"
            value={password}
            autoComplete="current-password"
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            required
          />
        </div>

        <button className="btn" disabled={busy}>
          {busy ? 'Logging in…' : 'Log in'}
        </button>

        <div className="switch">
          Don&apos;t have an account?{' '}
          <button type="button" onClick={onSwitch}>
            Sign up
          </button>
        </div>
      </form>
    </div>
  );
}
