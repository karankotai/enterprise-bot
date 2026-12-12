import { useEffect, useMemo, useState } from 'react';
import { api, getToken } from '../api.js';
import { useRealtime } from '../realtime.js';

const TEAM_FIELDS = [
  'name', 'short', 'captain', 'headCoach', 'homeGround',
  'titles', 'wins', 'losses', 'points',
];

const FIELD_LABELS = {
  name: 'Name',
  short: 'Short',
  captain: 'Captain',
  headCoach: 'Head coach',
  homeGround: 'Home ground',
  titles: 'Titles',
  wins: 'Wins',
  losses: 'Losses',
  points: 'Points',
};

/** De-duplicates notifications by id and keeps newest first. */
function mergeNotifications(list) {
  const seen = new Set();
  const out = [];
  for (const n of list) {
    if (seen.has(n._id)) continue;
    seen.add(n._id);
    out.push(n);
  }
  return out.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

function timeAgo(iso) {
  const secs = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (secs < 60) return 'just now';
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  return new Date(iso).toLocaleString();
}

function ballClass(label) {
  if (label === 'W') return 'wicket';
  if (label === '4') return 'four';
  if (label === '6') return 'six';
  if (label === 'wd') return 'wd';
  return '';
}

export default function Dashboard({ user, onLogout }) {
  const [teams, setTeams] = useState([]);
  const [subs, setSubs] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [match, setMatch] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const [t, s, n, m] = await Promise.all([
          api.teams(),
          api.subscriptions(),
          api.notifications({ limit: 100 }),
          api.matches(),
        ]);
        setTeams(t.teams);
        setSubs(s.subscriptions);
        setNotifications(mergeNotifications(n.notifications));
        setUnreadCount(n.unreadCount);
        setMatch(m.matches.find((x) => x.status === 'live') || m.matches[0] || null);
      } catch (err) {
        setError(err.message);
      }
    })();
  }, []);

  // Live push: notifications for this user, scores for everyone.
  useRealtime(getToken(), (msg) => {
    if (msg.type === 'notification') {
      setNotifications((prev) => mergeNotifications([msg.notification, ...prev]));
      setUnreadCount((c) => c + 1);
    } else if (msg.type === 'replay') {
      const incoming = [...msg.notifications].reverse();
      setNotifications((prev) => mergeNotifications([...incoming, ...prev]));
    } else if (msg.type === 'score') {
      setMatch((prev) => (!prev || prev.id === msg.match.id ? msg.match : prev));
    }
  });

  const followedIds = useMemo(() => new Set(subs.map((s) => s.team._id)), [subs]);

  const follow = async (teamId, fields = []) => {
    try {
      const { subscription } = await api.subscribe(teamId, fields);
      setSubs((prev) => [...prev.filter((s) => s.team._id !== teamId), subscription]);
    } catch (err) {
      setError(err.message);
    }
  };

  const unfollow = async (teamId) => {
    try {
      await api.unsubscribe(teamId);
      setSubs((prev) => prev.filter((s) => s.team._id !== teamId));
    } catch (err) {
      setError(err.message);
    }
  };

  const toggleField = (teamId, field) => {
    const sub = subs.find((s) => s.team._id === teamId);
    const current = sub?.fields || [];
    const next = current.includes(field)
      ? current.filter((f) => f !== field)
      : [...current, field];
    follow(teamId, next);
  };

  const markAllRead = async () => {
    try {
      await api.markAllRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <>
      <div className="topbar">
        <div className="brand">
          <span className="dot" />
          IPL Team Updates
        </div>
        <div className="right">
          <span className={`pill ${user.role === 'admin' ? 'admin' : 'user'}`}>
            {user.role}
          </span>
          <span>{user.username}</span>
          <button className="logout" onClick={onLogout}>
            Log out
          </button>
        </div>
      </div>

      {error && <div className="banner">{error}</div>}

      <div className="layout">
        <div>
          <Scorecard match={match} />
          <FollowedTeams
            subs={subs}
            onToggleField={toggleField}
            onUnfollow={unfollow}
          />
          <Discover teams={teams} followedIds={followedIds} onFollow={follow} />
        </div>
        <div>
          <Notifications
            items={notifications}
            unreadCount={unreadCount}
            onMarkAll={markAllRead}
          />
        </div>
      </div>
    </>
  );
}

function Scorecard({ match }) {
  if (!match) {
    return (
      <div className="card">
        <div className="card-head">
          <h2>Live score</h2>
        </div>
        <div className="empty">No match in progress.</div>
      </div>
    );
  }

  const live = match.status === 'live';

  return (
    <div className="card">
      <div className="card-head">
        <h2>Live score</h2>
        {live ? (
          <span className="badge">● LIVE</span>
        ) : (
          <span className="badge" style={{ background: 'rgba(147,160,196,.15)', color: 'var(--muted)' }}>
            COMPLETED
          </span>
        )}
      </div>

      <div className="score-top">
        <div className="teams-line">
          <b>{match.battingTeam.name}</b> vs {match.bowlingTeam.name}
        </div>
        <span className="tc-short">{match.bowlingTeam.short} bowling</span>
      </div>

      <div className="score-main">
        <div className="score-runs">
          {match.runs}/{match.wickets}
        </div>
        <div className="score-overs">
          {match.overs} / {match.totalOvers} overs
        </div>
      </div>

      <div className="balls">
        {match.currentOver.length === 0 ? (
          <span className="muted" style={{ fontSize: 13 }}>New over…</span>
        ) : (
          match.currentOver.map((b, i) => (
            <span key={i} className={`ball ${ballClass(b)}`}>
              {b}
            </span>
          ))
        )}
      </div>

      <div className="batters">
        {match.batters.map((b, i) => (
          <div key={i} className={`row-line${b.onStrike ? ' strike' : ''}`}>
            <span className="nm">
              {b.onStrike && <span className="star">* </span>}
              {b.name}
            </span>
            <span>
              <b>{b.runs}</b> <span className="muted">({b.balls})</span>
            </span>
          </div>
        ))}
      </div>

      <div className="bowler-line">
        <span>{match.bowler.name}</span>
        <span>
          {match.bowler.overs}-{match.bowler.runs}-{match.bowler.wickets}
        </span>
      </div>

      {!live && match.result && <div className="finished">{match.result}</div>}
    </div>
  );
}

function FollowedTeams({ subs, onToggleField, onUnfollow }) {
  return (
    <div className="card">
      <div className="card-head">
        <h2>Followed teams</h2>
        <span className="badge count">{subs.length}</span>
      </div>

      {subs.length === 0 && (
        <div className="empty">You&apos;re not following any team yet. Pick one below.</div>
      )}

      {subs.map((sub) => {
        const t = sub.team;
        return (
          <div className="team-card" key={t._id}>
            <div className="tc-head">
              <div>
                <div className="tc-name">{t.name}</div>
                <div className="stats">
                  <span><b>{t.titles}</b> titles</span>
                  <span><b>{t.wins}</b> W</span>
                  <span><b>{t.losses}</b> L</span>
                  <span><b>{t.points}</b> pts</span>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <span className="tc-short">{t.short}</span>
                <button className="sub-btn un" onClick={() => onUnfollow(t._id)}>
                  Unfollow
                </button>
              </div>
            </div>

            <div className="notify-label">Notify me about</div>
            <div className="chips">
              {TEAM_FIELDS.map((f) => (
                <button
                  key={f}
                  className={`chip${sub.fields.includes(f) ? ' on' : ''}`}
                  onClick={() => onToggleField(t._id, f)}
                >
                  {FIELD_LABELS[f]}
                </button>
              ))}
            </div>
            <div className="chip-hint">
              {sub.fields.length === 0
                ? 'Following all changes on this team.'
                : `Only ${sub.fields.map((f) => FIELD_LABELS[f]).join(', ')}.`}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Discover({ teams, followedIds, onFollow }) {
  const rest = teams.filter((t) => !followedIds.has(t._id));

  return (
    <div className="card">
      <div className="card-head">
        <h2>Discover teams</h2>
        <span className="badge count">{rest.length}</span>
      </div>

      {rest.length === 0 && <div className="empty">You already follow every team.</div>}

      {rest.map((t) => (
        <div
          className="tc-head"
          key={t._id}
          style={{ padding: '12px 0', borderBottom: '1px solid var(--border)' }}
        >
          <div>
            <div className="tc-name">
              {t.name} <span className="tc-short">{t.short}</span>
            </div>
            <div className="stats">
              <span><b>{t.titles}</b> titles</span>
              <span><b>{t.wins}</b> W</span>
              <span><b>{t.losses}</b> L</span>
              <span><b>{t.points}</b> pts</span>
            </div>
          </div>
          <button className="sub-btn" onClick={() => onFollow(t._id)}>
            Follow
          </button>
        </div>
      ))}
    </div>
  );
}

function Notifications({ items, unreadCount, onMarkAll }) {
  return (
    <div className="card">
      <div className="card-head">
        <h2>Notifications</h2>
        <div className="notice-tools">
          {unreadCount > 0 && (
            <>
              <span className="badge count">{unreadCount} new</span>
              <button className="link-btn" onClick={onMarkAll}>
                Mark all read
              </button>
            </>
          )}
        </div>
      </div>

      {items.length === 0 && (
        <div className="empty">No notifications yet. Follow a team to start.</div>
      )}

      {items.map((n) => (
        <div key={n._id} className={`notice ${n.read ? 'read' : 'unread'}`}>
          <span className="dot" />
          <div className="body">
            <div className="msg">{n.message}</div>
            {n.changes.length > 0 && (
              <div className="chg">
                {n.changes.map((c, i) => (
                  <span key={i}>
                    {c.field} → {String(c.value)}
                  </span>
                ))}
              </div>
            )}
            <div className="time">{timeAgo(n.createdAt)}</div>
          </div>
        </div>
      ))}
    </div>
  );
}
