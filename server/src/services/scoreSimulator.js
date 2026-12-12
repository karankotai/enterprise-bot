import { Match, oversString } from '../models/Match.js';
import { Team } from '../models/Team.js';

/**
 * Fictional player names — we have no roster collection, so the simulator
 * assigns names from these pools as batters/bowlers come and go.
 */
const PLAYER_POOL = [
  'A. Verma', 'R. Nair', 'S. Kapoor', 'M. Iyer', 'K. Rao', 'D. Menon',
  'V. Singh', 'T. Bose', 'N. Reddy', 'P. Joshi', 'H. Kulkarni', 'Y. Bhatt',
  'G. Malhotra', 'J. Saxena', 'C. Pillai', 'B. Mehta',
];
const BOWLER_POOL = [
  'Z. Khan', 'L. Choudhary', 'F. Ahmed', 'S. Trivedi',
  'K. Yadav', 'N. Saini', 'R. Pillai', 'A. Mishra',
];

/** Weighted ball outcomes. Probabilities sum to 1. */
const OUTCOMES = [
  { runs: 0, label: '•', p: 0.31 },
  { runs: 1, label: '1', p: 0.28 },
  { runs: 2, label: '2', p: 0.12 },
  { runs: 3, label: '3', p: 0.02 },
  { runs: 4, label: '4', p: 0.13 },
  { runs: 6, label: '6', p: 0.07 },
  { wicket: true, label: 'W', p: 0.04 },
  { extra: true, label: 'wd', p: 0.03 },
];

/** matchId (string) -> interval handle. */
const running = new Map();

function rollOutcome() {
  const r = Math.random();
  let acc = 0;
  for (const o of OUTCOMES) {
    acc += o.p;
    if (r <= acc) return o;
  }
  return OUTCOMES[0];
}

function swapStrike(batters) {
  for (const b of batters) b.onStrike = !b.onStrike;
}

/** Creates a fresh live match between two teams (batting first = teamA). */
export async function createLiveMatch({ teamAId, teamBId }) {
  const [a, b] = await Promise.all([
    Team.findById(teamAId),
    Team.findById(teamBId),
  ]);
  if (!a || !b) {
    throw Object.assign(new Error('team not found'), { status: 404 });
  }
  if (String(a._id) === String(b._id)) {
    throw Object.assign(new Error('teamA and teamB must differ'), { status: 400 });
  }

  return Match.create({
    battingTeam: { teamId: a._id, name: a.name, short: a.short },
    bowlingTeam: { teamId: b._id, name: b.name, short: b.short },
    batters: [
      { name: PLAYER_POOL[0], runs: 0, balls: 0, onStrike: true },
      { name: PLAYER_POOL[1], runs: 0, balls: 0, onStrike: false },
    ],
    bowler: { name: BOWLER_POOL[0], balls: 0, runs: 0, wickets: 0 },
    nextBatterIndex: 2,
  });
}

/** Advances the match by a single delivery and persists the new state. */
async function tick(matchId) {
  const match = await Match.findById(matchId);
  if (!match || match.status !== 'live') {
    stopSimulation(matchId);
    return;
  }

  const outcome = rollOutcome();
  let { runs, wickets, balls, nextBatterIndex } = match;
  let currentOver = [...match.currentOver];
  const batters = match.batters.map((b) => b.toObject());
  let bowler = match.bowler.toObject();

  if (outcome.extra) {
    // Wide: a run to the batting side, no legal ball consumed.
    runs += 1;
    bowler.runs += 1;
    currentOver.push(outcome.label);
  } else {
    const nextBall = balls + 1;
    if (nextBall > 1 && nextBall % 6 === 1) {
      // A new over begins: fresh bowler, reset the over strip, swap strike.
      currentOver = [];
      bowler = {
        name: BOWLER_POOL[Math.floor(nextBall / 6) % BOWLER_POOL.length],
        balls: 0,
        runs: 0,
        wickets: 0,
      };
      swapStrike(batters);
    }

    balls = nextBall;
    bowler.balls += 1;
    const striker = batters.find((b) => b.onStrike);

    if (outcome.wicket) {
      wickets += 1;
      bowler.wickets += 1;
      currentOver.push('W');
      Object.assign(striker, {
        name: PLAYER_POOL[nextBatterIndex % PLAYER_POOL.length],
        runs: 0,
        balls: 0,
      });
      nextBatterIndex += 1;
    } else {
      runs += outcome.runs;
      bowler.runs += outcome.runs;
      striker.runs += outcome.runs;
      striker.balls += 1;
      currentOver.push(outcome.label);
      if (outcome.runs % 2 === 1) swapStrike(batters);
    }
  }

  let status = match.status;
  let result = match.result;
  const allOut = wickets >= 10;
  const oversDone = balls >= match.totalOvers * 6;
  if (allOut || oversDone) {
    status = 'completed';
    result = `${match.battingTeam.name} finished on ${runs}/${wickets} (${oversString(balls)} ov)`;
  }

  await Match.updateOne(
    { _id: matchId },
    { $set: { runs, wickets, balls, batters, bowler, currentOver, nextBatterIndex, status, result } }
  );

  if (status === 'completed') {
    console.log(`[sim] match ${matchId} complete: ${result}`);
    stopSimulation(matchId);
  }
}

export function startSimulation(matchId, { intervalMs = 2000 } = {}) {
  const key = String(matchId);
  if (running.has(key)) return;
  const handle = setInterval(() => {
    tick(key).catch((err) => console.error('[sim] tick failed', err));
  }, intervalMs);
  running.set(key, handle);
  console.log(`[sim] simulation started for match ${key} (every ${intervalMs}ms)`);
}

export function stopSimulation(matchId) {
  const key = String(matchId);
  const handle = running.get(key);
  if (handle) {
    clearInterval(handle);
    running.delete(key);
    console.log(`[sim] simulation stopped for match ${key}`);
  }
}

/**
 * Boot helper: resume any in-progress match, or seed a brand-new demo match so
 * the dashboard always has a live scorecard to show once the DB is seeded.
 */
export async function bootstrapMatches({ intervalMs } = {}) {
  const live = await Match.find({ status: 'live' });
  if (live.length > 0) {
    for (const m of live) startSimulation(m._id, { intervalMs });
    console.log(`[sim] resumed ${live.length} live match(es)`);
    return;
  }

  const teams = await Team.find().sort({ name: 1 }).limit(2);
  if (teams.length < 2) return;
  const match = await createLiveMatch({
    teamAId: teams[0]._id,
    teamBId: teams[1]._id,
  });
  startSimulation(match._id, { intervalMs });
  console.log('[sim] seeded a demo live match');
}
