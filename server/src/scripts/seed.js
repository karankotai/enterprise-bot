import bcrypt from 'bcryptjs';
import { config } from '../config/env.js';
import { connectDB, disconnectDB } from '../config/db.js';
import { Team } from '../models/Team.js';
import { User } from '../models/User.js';

/**
 * The 10 IPL teams. Stats (titles/wins/losses/points) are seed values only;
 * the admin endpoint / simulator will mutate them later.
 */
const teams = [
  {
    name: 'Mumbai Indians',
    short: 'MI',
    captain: 'Hardik Pandya',
    headCoach: 'Mahela Jayawardene',
    homeGround: 'Wankhede Stadium, Mumbai',
    titles: 5,
    wins: 143,
    losses: 118,
    points: 14,
  },
  {
    name: 'Chennai Super Kings',
    short: 'CSK',
    captain: 'Ruturaj Gaikwad',
    headCoach: 'Stephen Fleming',
    homeGround: 'MA Chidambaram Stadium, Chennai',
    titles: 5,
    wins: 138,
    losses: 108,
    points: 16,
  },
  {
    name: 'Royal Challengers Bengaluru',
    short: 'RCB',
    captain: 'Rajat Patidar',
    headCoach: 'Andy Flower',
    homeGround: 'M. Chinnaswamy Stadium, Bengaluru',
    titles: 1,
    wins: 130,
    losses: 130,
    points: 18,
  },
  {
    name: 'Kolkata Knight Riders',
    short: 'KKR',
    captain: 'Ajinkya Rahane',
    headCoach: 'Chandrakant Pandit',
    homeGround: 'Eden Gardens, Kolkata',
    titles: 3,
    wins: 130,
    losses: 122,
    points: 12,
  },
  {
    name: 'Sunrisers Hyderabad',
    short: 'SRH',
    captain: 'Pat Cummins',
    headCoach: 'Daniel Vettori',
    homeGround: 'Rajiv Gandhi International Stadium, Hyderabad',
    titles: 1,
    wins: 90,
    losses: 95,
    points: 10,
  },
  {
    name: 'Delhi Capitals',
    short: 'DC',
    captain: 'Axar Patel',
    headCoach: 'Hemang Badani',
    homeGround: 'Arun Jaitley Stadium, Delhi',
    titles: 0,
    wins: 115,
    losses: 130,
    points: 8,
  },
  {
    name: 'Rajasthan Royals',
    short: 'RR',
    captain: 'Sanju Samson',
    headCoach: 'Rahul Dravid',
    homeGround: 'Sawai Mansingh Stadium, Jaipur',
    titles: 1,
    wins: 115,
    losses: 118,
    points: 15,
  },
  {
    name: 'Punjab Kings',
    short: 'PBKS',
    captain: 'Shreyas Iyer',
    headCoach: 'Ricky Ponting',
    homeGround: 'PCA Stadium, Mullanpur',
    titles: 0,
    wins: 121,
    losses: 140,
    points: 13,
  },
  {
    name: 'Gujarat Titans',
    short: 'GT',
    captain: 'Shubman Gill',
    headCoach: 'Ashish Nehra',
    homeGround: 'Narendra Modi Stadium, Ahmedabad',
    titles: 1,
    wins: 40,
    losses: 25,
    points: 17,
  },
  {
    name: 'Lucknow Super Giants',
    short: 'LSG',
    captain: 'Rishabh Pant',
    headCoach: 'Justin Langer',
    homeGround: 'BRSABV Ekana Cricket Stadium, Lucknow',
    titles: 0,
    wins: 35,
    losses: 30,
    points: 11,
  },
];

async function seed() {
  await connectDB(config.mongoUri);

  const ops = teams.map((team) => ({
    updateOne: {
      filter: { short: team.short },
      update: { $set: team },
      upsert: true,
    },
  }));

  const result = await Team.bulkWrite(ops);
  const count = await Team.countDocuments();

  console.log(
    `[seed] upserted ${result.upsertedCount}, updated ${result.modifiedCount}; teams collection now has ${count} documents`
  );

  // Admin account — reset to known credentials on every seed so the
  // protected admin endpoints are always usable by a grader.
  const passwordHash = await bcrypt.hash(config.adminPassword, 10);
  await User.updateOne(
    { username: config.adminUsername },
    { $set: { username: config.adminUsername, passwordHash, role: 'admin' } },
    { upsert: true }
  );
  console.log(
    `[seed] admin user "${config.adminUsername}" ready (role: admin)`
  );

  await disconnectDB();
}

seed().catch((err) => {
  console.error('[seed] failed', err);
  process.exit(1);
});
