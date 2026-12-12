import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { api, getToken, setToken } from './api.js';
import Login from './pages/Login.jsx';
import Signup from './pages/Signup.jsx';
import Dashboard from './pages/Dashboard.jsx';

export default function App() {
  const [user, setUser] = useState(null);
  const [view, setView] = useState('login');
  const [booted, setBooted] = useState(false);

  // Restore the session from a stored token on first load.
  useEffect(() => {
    if (!getToken()) {
      setBooted(true);
      return;
    }
    api
      .me()
      .then(({ user: me }) => setUser(me))
      .catch(() => setToken(null))
      .finally(() => setBooted(true));
  }, []);

  const onAuthed = ({ token, user: me }) => {
    setToken(token);
    setUser(me);
  };

  const onLogout = () => {
    setToken(null);
    setUser(null);
    setView('login');
  };

  if (!booted) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="size-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (user) return <Dashboard user={user} onLogout={onLogout} />;

  return view === 'signup' ? (
    <Signup onAuthed={onAuthed} onSwitch={() => setView('login')} />
  ) : (
    <Login onAuthed={onAuthed} onSwitch={() => setView('signup')} />
  );
}
