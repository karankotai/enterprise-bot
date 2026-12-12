import { useEffect, useMemo, useState } from 'react';
import { api, getToken } from '../api.js';
import { useRealtime } from '../realtime.js';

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

/** The "Notify me about" chips shown on a followed team (Figure 4). */
const NOTIFY_FIELDS = [
  'captain',
  'headCoach',
  'homeGround',
  'titles',
  'wins',
  'losses',
  'points',
];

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

/** "12.5" -> 12.833 overs, for rate calculations. */
function decimalOvers(overs) {
  const [whole, part] = String(overs).split('.');
  return Number(whole) + (Number(part) || 0) / 6;
}

function strikeRate(batter) {
  if (!batter.balls) return '0.0';
  return ((batter.runs / batter.balls) * 100).toFixed(1);
}

/** Runs conceded in the over currently displayed. Wides count as one run. */
function overRuns(balls) {
  return balls.reduce((total, b) => {
    if (b === 'W' || b === '•') return total;
    if (b === 'wd') return total + 1;
    return total + (Number(b) || 0);
  }, 0);
}

function ballClass(label) {
  if (label === 'W') return 'wicket';
  if (label === '4') return 'four';
  if (label === '6') return 'six';
  if (label === 'wd') return 'wd';
  return '';
}

function capitalize(text) {
  return text ? text[0].toUpperCase() + text.slice(1) : text;
}

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function noticeTitle(n) {
  const count = n.changes?.length || 0;
  if (count === 1) {
    return `${FIELD_LABELS[n.changes[0].field] || n.changes[0].field} updated`;
  }
  return `${count} fields updated`;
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

  const name = capitalize(user.username);

  return (
    <>
      <header className="topbar">
        <div className="brand">
          <span>
            <strong>IPL</strong> Live
          </span>
          <span className="live-badge">Stream live</span>
        </div>
        <div className="who">
          <span className="avatar">{name[0]}</span>
          <span className="who-name">{name}</span>
          <button className="btn-ghost" onClick={onLogout}>
            Log out
          </button>
        </div>
      </header>

      {error && <div className="banner">{error}</div>}

      <div className="shell">
        <main>
          <div className="greeting">
            <h1>
              {greeting()}, {name}
            </h1>
            <p>
              Following {subs.length} {subs.length === 1 ? 'team' : 'teams'} ·{' '}
              {unreadCount > 0 ? `${unreadCount} unread` : 'all caught up'}
            </p>
          </div>

          <Scorecard match={match} />

          <section className="block">
            <div className="block-head">
              <h2>My teams</h2>
              <span className="muted">
                {subs.length} of {teams.length} subscribed
              </span>
            </div>

            {subs.length === 0 ? (
              <div className="panel">
                <div className="empty">
                  You&apos;re not following any team yet. Pick one below.
                </div>
              </div>
            ) : (
              <div className="team-grid">
                {subs.map((sub) => (
                  <FollowCard
                    key={sub.team._id}
                    sub={sub}
                    notificationCount={
                      notifications.filter((n) => n.teamId === sub.team._id).length
                    }
                    onToggleField={toggleField}
                    onUnfollow={unfollow}
                    onEverything={() => follow(sub.team._id, [])}
                  />
                ))}
              </div>
            )}
          </section>

          <section className="block charts">
            <TitlesChart teams={teams} followedIds={followedIds} />
            <SeasonRecord subs={subs} />
          </section>

          <section className="block">
            <div className="block-head">
              <h2>Discover teams</h2>
            </div>
            <Discover teams={teams} followedIds={followedIds} onFollow={follow} />
          </section>
        </main>

        <aside>
          <Notifications
            items={notifications}
            unreadCount={unreadCount}
            onMarkAll={markAllRead}
          />
        </aside>
      </div>
    </>
  );
}

function Scorecard({ match }) {
  if (!match) {
    return (
      <div className="panel score-empty">
        <div className="empty">No match in progress.</div>
      </div>
    );
  }

  const live = match.status === 'live';
  const overs = decimalOvers(match.overs);
  const runRate = overs > 0 ? (match.runs / overs).toFixed(2) : '0.00';
  const progress = Math.min(100, (overs / (match.totalOvers || 20)) * 100);
  const thisOver = overRuns(match.currentOver);
  const econ = match.bowler.overs
    ? (match.bowler.runs / decimalOvers(match.bowler.overs)).toFixed(1)
    : '0.0';

  return (
    <>
      <div className="score">
        <div className="score-head">
          <div className="score-meta">
            {live && (
              <span className="live-pill">
                <i />
                LIVE
              </span>
            )}
            <span className="score-fixture">
              {match.battingTeam.name} v {match.bowlingTeam.name}
            </span>
          </div>
          {live && (
            <span className="feed">
              <i />
              Feed live
            </span>
          )}
        </div>

        <div className="score-body">
          <div className="score-runs">
            <span className="score-team">{match.battingTeam.short}</span>
            <span className="score-figure">
              {match.runs}/{match.wickets}
            </span>
          </div>
          <div className="score-stats">
            <div className="stat">
              <span className="stat-l">OVERS</span>
              <span className="stat-v">
                {match.overs} <small>/ {match.totalOvers}</small>
              </span>
            </div>
            <div className="stat">
              <span className="stat-l">RUN RATE</span>
              <span className="stat-v">{runRate}</span>
            </div>
          </div>
        </div>

        <div className="progress">
          <i style={{ width: `${progress}%` }} />
        </div>
      </div>

      <div className="score-detail">
        <table className="ttable">
          <thead>
            <tr>
              <th>BATTER</th>
              <th>R</th>
              <th>B</th>
              <th>SR</th>
            </tr>
          </thead>
          <tbody>
            {match.batters.map((b, i) => (
              <tr key={i} className={b.onStrike ? 'strike' : ''}>
                <td>
                  {b.name}
                  {b.onStrike && <span className="star"> *</span>}
                </td>
                <td>{b.runs}</td>
                <td>{b.balls}</td>
                <td>{strikeRate(b)}</td>
              </tr>
            ))}
          </tbody>
          <thead>
            <tr>
              <th>BOWLER</th>
              <th>O</th>
              <th>R-W</th>
              <th>ECON</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>{match.bowler.name}</td>
              <td>{match.bowler.overs}</td>
              <td>
                {match.bowler.runs}-{match.bowler.wickets}
              </td>
              <td>{econ}</td>
            </tr>
          </tbody>
        </table>

        <div className="over-box">
          <div className="over-head">
            <span>THIS OVER · {thisOver}</span>
            <b>{thisOver} runs</b>
          </div>
          <div className="balls">
            {match.currentOver.length === 0 ? (
              <span className="muted" style={{ fontSize: 12 }}>
                New over…
              </span>
            ) : (
              match.currentOver.map((b, i) => (
                <span key={i} className={`ball ${ballClass(b)}`}>
                  {b === '•' ? '' : b}
                </span>
              ))
            )}
          </div>
        </div>
      </div>
    </>
  );
}

function FollowCard({ sub, notificationCount, onToggleField, onUnfollow, onEverything }) {
  const t = sub.team;
  const all = sub.fields.length === 0;

  return (
    <article className="team-card">
      <div className="tc-top">
        <span className="crest">{t.short}</span>
        <div className="tc-id">
          <div className="tc-name">{t.name}</div>
          <div className="tc-sub">
            {all ? 'All updates' : `${sub.fields.length} fields`} ·{' '}
            {notificationCount} notification{notificationCount === 1 ? '' : 's'}
          </div>
        </div>
        <button className="link muted" onClick={() => onUnfollow(t._id)}>
          Unfollow
        </button>
      </div>

      <div className="stat-triple">
        <div className="stat-box">
          <span className="stat-l">TITLES</span>
          <span className="stat-v">{t.titles}</span>
        </div>
        <div className="stat-box">
          <span className="stat-l">RECORD</span>
          <span className="stat-v">
            {t.wins}-{t.losses}
          </span>
        </div>
        <div className="stat-box">
          <span className="stat-l">POINTS</span>
          <span className="stat-v">{t.points}</span>
        </div>
      </div>

      <ul className="facts">
        <li>
          <span>Captain</span>
          <b>{t.captain}</b>
        </li>
        <li>
          <span>Head coach</span>
          <b>{t.headCoach}</b>
        </li>
        <li>
          <span>Home ground</span>
          <b>{t.homeGround}</b>
        </li>
      </ul>

      <div className="notify-label">Notify me about</div>
      <div className="chips">
        <button className={`chip${all ? ' on' : ''}`} onClick={onEverything}>
          Everything
        </button>
        {NOTIFY_FIELDS.map((f) => (
          <button
            key={f}
            className={`chip${sub.fields.includes(f) ? ' on' : ''}`}
            onClick={() => onToggleField(t._id, f)}
          >
            {FIELD_LABELS[f]}
          </button>
        ))}
      </div>
    </article>
  );
}

function TitlesChart({ teams, followedIds }) {
  const sorted = [...teams].sort((a, b) => b.titles - a.titles);
  const max = Math.max(1, ...sorted.map((t) => t.titles));

  return (
    <article className="panel">
      <div className="panel-head">
        <h2>IPL titles</h2>
        <div className="legend">
          <span className="lg following">Following</span>
          <span className="lg">Other</span>
        </div>
      </div>
      <div className="bars">
        {sorted.map((t) => (
          <div className="bar-col" key={t._id}>
            <span className="bar-val">{t.titles}</span>
            <div
              className={`bar${followedIds.has(t._id) ? ' on' : ''}`}
              style={{ height: `${(t.titles / max) * 120}px` }}
            />
            <span className="bar-lab">{t.short}</span>
          </div>
        ))}
      </div>
    </article>
  );
}

function SeasonRecord({ subs }) {
  return (
    <article className="panel">
      <div className="panel-head">
        <h2>Season record</h2>
        <div className="legend">
          <span className="lg won">Won</span>
          <span className="lg">Lost</span>
        </div>
      </div>

      {subs.length === 0 ? (
        <div className="empty">Follow a team to see its season record.</div>
      ) : (
        subs.map((sub) => {
          const t = sub.team;
          const total = Math.max(1, t.wins + t.losses);
          return (
            <div className="rec-row" key={t._id}>
              <span className="rec-name">{t.short}</span>
              <div className="rec-bars">
                <div className="rec-win" style={{ width: `${(t.wins / total) * 100}%` }} />
                <div className="rec-loss" style={{ width: `${(t.losses / total) * 100}%` }} />
              </div>
              <span className="rec-txt">
                {t.wins}W {t.losses}L · <b>{t.points} pts</b>
              </span>
            </div>
          );
        })
      )}
    </article>
  );
}

function Discover({ teams, followedIds, onFollow }) {
  const rest = teams.filter((t) => !followedIds.has(t._id));

  if (rest.length === 0) {
    return (
      <div className="panel">
        <div className="empty">You already follow every team.</div>
      </div>
    );
  }

  return (
    <div className="discover-grid">
      {rest.map((t) => (
        <article className="dcard" key={t._id}>
          <span className="crest sm">{t.short}</span>
          <div className="dcard-body">
            <div className="dcard-name">{t.name}</div>
            <div className="dcard-sub">
              {t.titles} {t.titles === 1 ? 'title' : 'titles'} · {t.captain}
            </div>
          </div>
          <button className="btn-follow" onClick={() => onFollow(t._id)}>
            Follow
          </button>
        </article>
      ))}
    </div>
  );
}

function Notifications({ items, unreadCount, onMarkAll }) {
  const [tab, setTab] = useState('all');
  const shown = tab === 'unread' ? items.filter((n) => !n.read) : items;

  return (
    <article className="panel">
      <div className="panel-head">
        <h2>Notifications</h2>
        <button className="link" onClick={onMarkAll}>
          Mark all read
        </button>
      </div>

      <div className="tabs">
        <button
          className={`tab${tab === 'all' ? ' on' : ''}`}
          onClick={() => setTab('all')}
        >
          All <span className="tab-n">{items.length}</span>
        </button>
        <button
          className={`tab${tab === 'unread' ? ' on' : ''}`}
          onClick={() => setTab('unread')}
        >
          Unread <span className="tab-n">{unreadCount}</span>
        </button>
      </div>

      {shown.length === 0 ? (
        <div className="empty">Nothing here yet.</div>
      ) : (
        <div className="notice-list">
          {shown.map((n) => (
            <div key={n._id} className={`notice${n.read ? '' : ' unread'}`}>
              <span className="crest sm">{n.teamShort || '—'}</span>
              <div className="notice-body">
                <div className="notice-title">{noticeTitle(n)}</div>
                {n.changes?.length === 1 && (
                  <div className="notice-val">{String(n.changes[0].value)}</div>
                )}
                {n.changes?.length > 1 && (
                  <div className="notice-table">
                    {n.changes.map((c, i) => (
                      <div className="r" key={i}>
                        <span>{FIELD_LABELS[c.field] || c.field}</span>
                        <b>{String(c.value)}</b>
                      </div>
                    ))}
                  </div>
                )}
                <div className="notice-foot">
                  {n.teamName} · {timeAgo(n.createdAt)}
                </div>
              </div>
              {!n.read && <span className="unread-dot" />}
            </div>
          ))}
        </div>
      )}
    </article>
  );
}
