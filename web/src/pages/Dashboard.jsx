import { useEffect, useMemo, useState } from 'react';
import { Activity, Compass, LogOut, Radio, Trophy } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, XAxis, YAxis } from 'recharts';
import { toast } from 'sonner';

import { api, getToken } from '../api.js';
import { useRealtime } from '../realtime.js';
import { cn } from '@/lib/utils';

import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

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
  if (label === 'W') return 'bg-destructive text-white';
  if (label === '4') return 'bg-primary text-primary-foreground';
  if (label === '6') return 'bg-success text-white';
  if (label === 'wd') return 'bg-muted text-muted-foreground';
  return 'bg-secondary text-secondary-foreground';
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

/** Team logo lockup served from /public/logos, keyed by the team's short code. */
function logoUrl(short) {
  return `/logos/${String(short).toLowerCase()}.png`;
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
      // Follow the match on screen, and jump to a new one once it goes live.
      setMatch((prev) => {
        if (!prev || msg.match.id === prev.id) return msg.match;
        return msg.match.status === 'live' && prev.status !== 'live' ? msg.match : prev;
      });
    }
  });

  const followedIds = useMemo(() => new Set(subs.map((s) => s.team._id)), [subs]);

  const follow = async (teamId, fields = []) => {
    try {
      const { subscription } = await api.subscribe(teamId, fields);
      setSubs((prev) => [...prev.filter((s) => s.team._id !== teamId), subscription]);
      toast.success('Followed team');
    } catch (err) {
      toast.error(err.message);
    }
  };

  const unfollow = async (teamId) => {
    try {
      await api.unsubscribe(teamId);
      setSubs((prev) => prev.filter((s) => s.team._id !== teamId));
      toast.success('Unfollowed team');
    } catch (err) {
      toast.error(err.message);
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
      toast.error(err.message);
    }
  };

  const name = capitalize(user.username);

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="text-base font-semibold tracking-tight">
              <span className="text-primary">IPL</span> Live
            </span>
            <Badge variant="secondary" className="gap-1.5 text-[10px] tracking-wide uppercase">
              <Radio className="size-3 text-success" />
              Stream live
            </Badge>
          </div>

          <div className="flex items-center gap-3">
            <Avatar className="size-8">
              <AvatarFallback className="bg-primary font-medium text-primary-foreground">
                {name[0]}
              </AvatarFallback>
            </Avatar>
            <span className="hidden text-sm font-medium sm:inline">{name}</span>
            <Button variant="ghost" size="sm" onClick={onLogout}>
              <LogOut />
              Log out
            </Button>
          </div>
        </div>
      </header>

      {error && (
        <div className="mx-auto max-w-6xl px-4 pt-4 sm:px-6">
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
            {error}
          </div>
        </div>
      )}

      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <main className="space-y-6">
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold tracking-tight">
              {greeting()}, {name}
            </h1>
            <p className="text-sm text-muted-foreground">
              Following {subs.length} {subs.length === 1 ? 'team' : 'teams'} ·{' '}
              {unreadCount > 0 ? `${unreadCount} unread` : 'all caught up'}
            </p>
          </div>

          <Scorecard match={match} />

          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="inline-flex items-center gap-2 text-sm font-semibold tracking-wide text-muted-foreground uppercase">
                <Trophy className="size-3.5" />
                My teams
              </h2>
              <span className="text-xs text-muted-foreground">
                {subs.length} of {teams.length} subscribed
              </span>
            </div>

            {subs.length === 0 ? (
              <Card>
                <CardContent className="py-8 text-center text-sm text-muted-foreground">
                  You&apos;re not following any team yet. Pick one below.
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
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

          <section className="grid gap-4 lg:grid-cols-2">
            <TitlesChart teams={teams} followedIds={followedIds} />
            <SeasonRecord subs={subs} />
          </section>

          <section className="space-y-3">
            <h2 className="inline-flex items-center gap-2 text-sm font-semibold tracking-wide text-muted-foreground uppercase">
              <Compass className="size-3.5" />
              Discover teams
            </h2>
            <Discover teams={teams} followedIds={followedIds} onFollow={follow} />
          </section>
        </main>

        <aside className="lg:sticky lg:top-20 lg:h-fit">
          <Notifications
            items={notifications}
            unreadCount={unreadCount}
            onMarkAll={markAllRead}
          />
        </aside>
      </div>
    </div>
  );
}

function Scorecard({ match }) {
  if (!match) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-sm text-muted-foreground">
          No match in progress.
        </CardContent>
      </Card>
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
    <Card className="gap-0 overflow-hidden p-0">
      <div className="space-y-4 bg-navy p-5 text-white">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            {live && (
              <Badge className="gap-1.5 bg-destructive text-white">
                <span className="size-1.5 animate-pulse rounded-full bg-white" />
                LIVE
              </Badge>
            )}
            <span className="text-sm text-white/70">
              {match.battingTeam.name} v {match.bowlingTeam.name}
            </span>
          </div>
          {live && (
            <span className="inline-flex items-center gap-1.5 text-xs text-white/60">
              <Activity className="size-3.5" />
              Feed live
            </span>
          )}
        </div>

        <div className="flex items-end justify-between gap-4">
          <div className="flex items-baseline gap-3">
            <span className="text-3xl font-semibold tracking-tight">
              {match.battingTeam.short}
            </span>
            <span className="text-3xl font-semibold tabular-nums">
              {match.runs}/{match.wickets}
            </span>
          </div>
          <div className="flex gap-6 text-right">
            <div>
              <div className="text-[10px] tracking-wide text-white/50 uppercase">Overs</div>
              <div className="text-lg font-semibold tabular-nums">
                {match.overs} <span className="text-xs text-white/50">/ {match.totalOvers}</span>
              </div>
            </div>
            <div>
              <div className="text-[10px] tracking-wide text-white/50 uppercase">Run rate</div>
              <div className="text-lg font-semibold tabular-nums">{runRate}</div>
            </div>
          </div>
        </div>

        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
          <div className="h-full rounded-full bg-primary" style={{ width: `${progress}%` }} />
        </div>
      </div>

      <div className="space-y-4 p-5">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="px-0">BATTER</TableHead>
              <TableHead className="px-0 text-right">R</TableHead>
              <TableHead className="px-0 text-right">B</TableHead>
              <TableHead className="px-0 text-right">SR</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {match.batters.map((b, i) => (
              <TableRow key={i} className="hover:bg-transparent">
                <TableCell className="px-0 font-medium">
                  {b.name}
                  {b.onStrike && <span className="text-primary"> *</span>}
                </TableCell>
                <TableCell className="px-0 text-right tabular-nums">{b.runs}</TableCell>
                <TableCell className="px-0 text-right tabular-nums">{b.balls}</TableCell>
                <TableCell className="px-0 text-right tabular-nums">{strikeRate(b)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="px-0">BOWLER</TableHead>
              <TableHead className="px-0 text-right">O</TableHead>
              <TableHead className="px-0 text-right">R-W</TableHead>
              <TableHead className="px-0 text-right">ECON</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow className="hover:bg-transparent">
              <TableCell className="px-0 font-medium">{match.bowler.name}</TableCell>
              <TableCell className="px-0 text-right tabular-nums">{match.bowler.overs}</TableCell>
              <TableCell className="px-0 text-right tabular-nums">
                {match.bowler.runs}-{match.bowler.wickets}
              </TableCell>
              <TableCell className="px-0 text-right tabular-nums">{econ}</TableCell>
            </TableRow>
          </TableBody>
        </Table>

        <div className="rounded-lg border bg-muted/40 p-3">
          <div className="mb-2 flex items-center justify-between text-[10px] tracking-wide text-muted-foreground uppercase">
            <span>This over · {thisOver}</span>
            <b className="text-foreground">{thisOver} runs</b>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {match.currentOver.length === 0 ? (
              <span className="text-xs text-muted-foreground">New over…</span>
            ) : (
              match.currentOver.map((b, i) => (
                <span
                  key={i}
                  className={cn(
                    'inline-flex size-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums',
                    ballClass(b)
                  )}
                >
                  {b === '•' ? '-' : b}
                </span>
              ))
            )}
          </div>
        </div>
      </div>
    </Card>
  );
}

function StatBox({ label, value }) {
  return (
    <div className="rounded-lg border bg-muted/30 px-2 py-2 text-center">
      <div className="text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
        {label}
      </div>
      <div className="text-lg font-semibold tabular-nums">{value}</div>
    </div>
  );
}

function Fact({ label, value }) {
  return (
    <li className="flex items-center justify-between gap-4 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="truncate font-medium">{value}</span>
    </li>
  );
}

/** Official team crest, contained inside a fixed tile so rows stay aligned. */
function TeamLogo({ short, name, className }) {
  return (
    <span
      className={cn(
        'flex shrink-0 items-center justify-center rounded-md border bg-white p-1',
        className
      )}
    >
      {short && (
        <img
          src={logoUrl(short)}
          alt={name ? `${name} logo` : ''}
          className="h-full w-full object-contain"
        />
      )}
    </span>
  );
}

function FollowCard({ sub, notificationCount, onToggleField, onUnfollow, onEverything }) {
  const t = sub.team;
  const all = sub.fields.length === 0;

  return (
    <Card className="gap-4">
      <CardHeader>
        <div className="flex min-w-0 items-center gap-3">
          <TeamLogo short={t.short} name={t.name} className="h-10 w-14" />
          <div className="min-w-0">
            <CardTitle className="truncate text-base">{t.name}</CardTitle>
            <CardDescription className="truncate">
              {all ? 'All updates' : `${sub.fields.length} fields`} · {notificationCount}{' '}
              notification{notificationCount === 1 ? '' : 's'}
            </CardDescription>
          </div>
        </div>
        <CardAction>
          <Button
            variant="ghost"
            size="sm"
            className="text-muted-foreground"
            onClick={() => onUnfollow(t._id)}
          >
            Unfollow
          </Button>
        </CardAction>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="grid grid-cols-3 gap-2">
          <StatBox label="Titles" value={t.titles} />
          <StatBox label="Record" value={`${t.wins}-${t.losses}`} />
          <StatBox label="Points" value={t.points} />
        </div>

        <ul className="space-y-1.5">
          <Fact label="Captain" value={t.captain} />
          <Fact label="Head coach" value={t.headCoach} />
          <Fact label="Home ground" value={t.homeGround} />
        </ul>

        <Separator />

        <div className="space-y-2">
          <div className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Notify me about
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Button
              size="xs"
              variant={all ? 'default' : 'outline'}
              className="rounded-full"
              onClick={onEverything}
            >
              Everything
            </Button>
            {NOTIFY_FIELDS.map((f) => (
              <Button
                key={f}
                size="xs"
                variant={sub.fields.includes(f) ? 'default' : 'outline'}
                className="rounded-full"
                onClick={() => onToggleField(t._id, f)}
              >
                {FIELD_LABELS[f]}
              </Button>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function TitlesChart({ teams, followedIds }) {
  const data = [...teams]
    .sort((a, b) => b.titles - a.titles)
    .map((t) => ({ short: t.short, titles: t.titles, following: followedIds.has(t._id) }));

  return (
    <Card>
      <CardHeader>
        <CardTitle>IPL titles</CardTitle>
        <CardAction className="flex items-center gap-3 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <i className="size-2 rounded-full bg-primary" /> Following
          </span>
          <span className="inline-flex items-center gap-1.5">
            <i className="size-2 rounded-full bg-border" /> Other
          </span>
        </CardAction>
      </CardHeader>
      <CardContent>
        <ChartContainer
          config={{ titles: { label: 'Titles', color: 'var(--primary)' } }}
          className="h-[220px] w-full"
        >
          <BarChart data={data} margin={{ top: 8 }}>
            <CartesianGrid vertical={false} strokeDasharray="3 3" />
            <XAxis dataKey="short" tickLine={false} axisLine={false} tickMargin={8} interval={0} />
            <YAxis hide />
            <ChartTooltip cursor={false} content={<ChartTooltipContent hideLabel />} />
            <Bar dataKey="titles" radius={6}>
              {data.map((d) => (
                <Cell key={d.short} fill={d.following ? 'var(--primary)' : 'var(--border)'} />
              ))}
            </Bar>
          </BarChart>
        </ChartContainer>
      </CardContent>
    </Card>
  );
}

function SeasonRecord({ subs }) {
  const data = subs.map((s) => ({
    short: s.team.short,
    wins: s.team.wins,
    losses: s.team.losses,
  }));

  return (
    <Card>
      <CardHeader>
        <CardTitle>Season record</CardTitle>
        <CardAction className="flex items-center gap-3 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <i className="size-2 rounded-full bg-success" /> Won
          </span>
          <span className="inline-flex items-center gap-1.5">
            <i className="size-2 rounded-full bg-border" /> Lost
          </span>
        </CardAction>
      </CardHeader>
      <CardContent>
        {subs.length === 0 ? (
          <div className="py-14 text-center text-sm text-muted-foreground">
            Follow a team to see its season record.
          </div>
        ) : (
          <ChartContainer
            config={{
              wins: { label: 'Won', color: 'var(--success)' },
              losses: { label: 'Lost', color: 'var(--border)' },
            }}
            className="h-[220px] w-full"
          >
            <BarChart data={data} layout="vertical" margin={{ left: 4, right: 12 }}>
              <XAxis type="number" hide />
              <YAxis
                type="category"
                dataKey="short"
                tickLine={false}
                axisLine={false}
                width={44}
              />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Bar dataKey="wins" stackId="a" fill="var(--color-wins)" radius={[4, 0, 0, 4]} barSize={14} />
              <Bar dataKey="losses" stackId="a" fill="var(--color-losses)" radius={[0, 4, 4, 0]} barSize={14} />
            </BarChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  );
}

function Discover({ teams, followedIds, onFollow }) {
  const rest = teams.filter((t) => !followedIds.has(t._id));

  if (rest.length === 0) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-sm text-muted-foreground">
          You already follow every team.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {rest.map((t) => (
        <Card key={t._id} className="flex-row items-center gap-3 p-4">
          <TeamLogo short={t.short} name={t.name} className="h-9 w-12" />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium">{t.name}</div>
            <div className="truncate text-xs text-muted-foreground">
              {t.titles} {t.titles === 1 ? 'title' : 'titles'} · {t.captain}
            </div>
          </div>
          <Button size="sm" onClick={() => onFollow(t._id)}>
            Follow
          </Button>
        </Card>
      ))}
    </div>
  );
}

function Notifications({ items, unreadCount, onMarkAll }) {
  const unread = items.filter((n) => !n.read);

  const renderList = (shown) =>
    shown.length === 0 ? (
      <div className="py-12 text-center text-sm text-muted-foreground">Nothing here yet.</div>
    ) : (
      <ul className="divide-y">
        {shown.map((n) => (
          <li key={n._id} className={cn('flex gap-3 px-4 py-3', !n.read && 'bg-accent/40')}>
            <TeamLogo short={n.teamShort} className="h-8 w-10" />

            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-start justify-between gap-2">
                <span className="text-sm font-medium">{noticeTitle(n)}</span>
                {!n.read && <span className="mt-1 size-1.5 shrink-0 rounded-full bg-primary" />}
              </div>

              {n.changes?.length === 1 && (
                <div className="text-sm font-semibold">{String(n.changes[0].value)}</div>
              )}

              {n.changes?.length > 1 && (
                <Table>
                  <TableBody>
                    {n.changes.map((c) => (
                      <TableRow key={c.field} className="border-0 hover:bg-transparent">
                        <TableCell className="px-0 py-0.5 text-xs text-muted-foreground">
                          {FIELD_LABELS[c.field] || c.field}
                        </TableCell>
                        <TableCell className="px-0 py-0.5 text-right text-xs font-semibold">
                          {String(c.value)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}

              <div className="text-xs text-muted-foreground">
                {n.teamName} · {timeAgo(n.createdAt)}
              </div>
            </div>
          </li>
        ))}
      </ul>
    );

  return (
    <Card className="gap-0 overflow-hidden py-0">
      <CardHeader className="flex flex-row items-center justify-between border-b py-4">
        <CardTitle className="text-base">Notifications</CardTitle>
        <Button variant="link" size="sm" className="h-auto p-0" onClick={onMarkAll}>
          Mark all read
        </Button>
      </CardHeader>

      <Tabs defaultValue="all" className="gap-0">
        <div className="border-b px-4 py-2">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="all">
              All <span className="ml-1 text-xs text-muted-foreground">{items.length}</span>
            </TabsTrigger>
            <TabsTrigger value="unread">
              Unread <span className="ml-1 text-xs text-muted-foreground">{unreadCount}</span>
            </TabsTrigger>
          </TabsList>
        </div>

        <ScrollArea className="h-[60vh] lg:h-[calc(100vh-13rem)]">
          <TabsContent value="all" className="mt-0">
            {renderList(items)}
          </TabsContent>
          <TabsContent value="unread" className="mt-0">
            {renderList(unread)}
          </TabsContent>
        </ScrollArea>
      </Tabs>
    </Card>
  );
}
