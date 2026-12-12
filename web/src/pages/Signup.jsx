import { useState } from 'react';
import { api } from '../api.js';

export default function Signup({ onAuthed, onSwitch }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (password !== confirm) {
      setError('Passwords do not match');
      return;
    }
    setBusy(true);
    try {
      onAuthed(await api.register(username.trim(), password));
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
          <h1>Create your account</h1>
        </div>
        <p className="sub">Subscribe to teams and get notified the moment they change.</p>

        {error && <div className="error">{error}</div>}

        <div className="field">
          <label htmlFor="u">Username</label>
          <input
            id="u"
            value={username}
            autoComplete="username"
            onChange={(e) => setUsername(e.target.value)}
            placeholder="pick a username"
            required
          />
        </div>
        <div className="field">
          <label htmlFor="p">Password</label>
          <input
            id="p"
            type="password"
            value={password}
            autoComplete="new-password"
            onChange={(e) => setPassword(e.target.value)}
            placeholder="at least 6 characters"
            minLength={6}
            required
          />
        </div>
        <div className="field">
          <label htmlFor="c">Confirm password</label>
          <input
            id="c"
            type="password"
            value={confirm}
            autoComplete="new-password"
            onChange={(e) => setConfirm(e.target.value)}
            placeholder="repeat password"
            minLength={6}
            required
          />
        </div>

        <button className="btn" disabled={busy}>
          {busy ? 'Creating account…' : 'Create account'}
        </button>

        <div className="switch">
          Already have an account?{' '}
          <button type="button" onClick={onSwitch}>
            Log in
          </button>
        </div>
      </form>
    </div>
  );
}
