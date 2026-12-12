import { useState } from 'react';
import { api } from '../api.js';
import AuthShell from './AuthShell.jsx';

export default function Signup({ onAuthed, onSwitch }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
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
    <AuthShell>
      <h2>Create your account</h2>
      <p className="sub">Pick a username to start following teams.</p>

      <div className="seg">
        <button type="button" className="seg-btn" onClick={onSwitch}>
          Log in
        </button>
        <button type="button" className="seg-btn on">
          Register
        </button>
      </div>

      {error && <div className="error">{error}</div>}

      <form onSubmit={submit}>
        <div className="field">
          <label htmlFor="u">Username</label>
          <input
            id="u"
            value={username}
            autoComplete="username"
            onChange={(e) => setUsername(e.target.value)}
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
            minLength={6}
            required
          />
        </div>

        <button className="btn" disabled={busy}>
          {busy ? 'Creating account…' : 'Create account'}
        </button>
      </form>
    </AuthShell>
  );
}
