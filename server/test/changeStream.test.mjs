/**
 * Integration test for the change-stream pipeline.
 *
 * Proves that writes made DIRECTLY in MongoDB (bypassing the API, as a
 * script or mongosh would) still produce notifications — the core of req 7 —
 * and that multi-field writes are grouped (req 8) and field filters are
 * honoured (req 10).
 *
 * Runs against an isolated database (ipl_notify_test) and drops it afterwards,
 * so it is safe to run whether or not the API server is running.
 *
 *   cd server && npm test
 */
import mongoose from 'mongoose';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { Team } from '../src/models/Team.js';
import { User } from '../src/models/User.js';
import { Subscription } from '../src/models/Subscription.js';
import { Notification } from '../src/models/Notification.js';
import { startTeamWatcher, stopTeamWatcher } from '../src/services/teamWatcher.js';

const TEST_URI =
  process.env.MONGODB_URI_TEST ||
  'mongodb://localhost:27017/ipl_notify_test?replicaSet=rs0';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let passed = 0;
let failed = 0;

function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  [${detail}]` : ''}`);
  if (ok) passed += 1;
  else failed += 1;
}

async function waitForCount(userId, target, timeoutMs = 6000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const count = await Notification.countDocuments({ userId });
    if (count >= target) return count;
    await sleep(100);
  }
  return Notification.countDocuments({ userId });
}

async function main() {
  await connectDB(TEST_URI);

  // Fresh, isolated fixtures.
  await Promise.all([
    Team.deleteMany({}),
    User.deleteMany({}),
    Subscription.deleteMany({}),
    Notification.deleteMany({}),
  ]);

  const team = await Team.create({
    name: 'Test Titans',
    short: 'TT',
    captain: 'Original Captain',
    headCoach: 'Coach',
    homeGround: 'Original Ground',
    titles: 0,
    wins: 0,
    losses: 0,
    points: 0,
  });
  const user = await User.create({ username: 'cs_test_user', passwordHash: 'x' });
  await Subscription.create({
    userId: user._id,
    teamId: team._id,
    fields: ['points', 'captain'],
  });

  startTeamWatcher();
  await sleep(800); // let the change stream open

  // Raw driver writes — NOT through the API or the watcher's own code path.
  const raw = mongoose.connection.db.collection('teams');

  // 1) Multi-field write touching two followed fields => ONE grouped notification.
  await raw.updateOne(
    { _id: team._id },
    { $set: { points: 10, captain: 'New Captain' } }
  );
  await waitForCount(user._id, 1);

  let docs = await Notification.find({ userId: user._id }).sort({ createdAt: 1 });
  check('raw MongoDB write triggers a notification (req 7)', docs.length === 1, `count=${docs.length}`);
  check(
    'multi-field write yields ONE grouped notification (req 8)',
    docs.length === 1 &&
      docs[0].changes.length === 2 &&
      ['points', 'captain'].every((f) => docs[0].changes.some((c) => c.field === f)),
    docs[0]?.changes.map((c) => c.field).join(', ') || 'none'
  );

  // 2) Write touching only an UNfollowed field => no notification.
  await raw.updateOne({ _id: team._id }, { $set: { homeGround: 'New Ground' } });
  await sleep(1500);
  docs = await Notification.find({ userId: user._id });
  check('unfollowed-field change does NOT notify (req 10)', docs.length === 1, `count=${docs.length}`);

  // 3) Mixed write => notification keeps only the followed field.
  await raw.updateOne(
    { _id: team._id },
    { $set: { points: 20, homeGround: 'Another Ground' } }
  );
  await waitForCount(user._id, 2);
  docs = await Notification.find({ userId: user._id }).sort({ createdAt: 1 });
  const last = docs[docs.length - 1];
  check(
    'field filter keeps only followed fields in a grouped change',
    docs.length === 2 && last.changes.length === 1 && last.changes[0].field === 'points',
    last?.changes.map((c) => c.field).join(', ') || 'none'
  );

  // Teardown.
  await stopTeamWatcher();
  await mongoose.connection.db.dropDatabase();
  await disconnectDB();

  console.log(`\n${failed === 0 ? 'ALL PASS' : 'SOME FAILED'}  (${passed} passed, ${failed} failed)`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error('test error:', err);
  process.exit(1);
});
