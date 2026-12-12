import mongoose from 'mongoose';

const teamRefSchema = new mongoose.Schema(
  {
    teamId: { type: mongoose.Schema.Types.ObjectId, ref: 'Team' },
    name: { type: String, default: '' },
    short: { type: String, default: '' },
  },
  { _id: false }
);

const batterSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    runs: { type: Number, default: 0 },
    balls: { type: Number, default: 0 },
    onStrike: { type: Boolean, default: false },
  },
  { _id: false }
);

const bowlerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    /** Legal balls bowled in the current over. */
    balls: { type: Number, default: 0 },
    runs: { type: Number, default: 0 },
    wickets: { type: Number, default: 0 },
  },
  { _id: false }
);

const matchSchema = new mongoose.Schema(
  {
    battingTeam: { type: teamRefSchema, required: true },
    bowlingTeam: { type: teamRefSchema, required: true },
    status: { type: String, enum: ['live', 'completed'], default: 'live' },
    totalOvers: { type: Number, default: 20 },
    runs: { type: Number, default: 0 },
    wickets: { type: Number, default: 0 },
    /** Legal balls bowled in the innings. */
    balls: { type: Number, default: 0 },
    batters: { type: [batterSchema], default: [] },
    bowler: { type: bowlerSchema, required: true },
    /** Labels of the balls in the over currently in progress, e.g. ["1","4","W","•"]. */
    currentOver: { type: [String], default: [] },
    /** Rolls the fictional player pool forward so new batters get fresh names. */
    nextBatterIndex: { type: Number, default: 0 },
    result: { type: String, default: '' },
  },
  { timestamps: true }
);

export const Match = mongoose.model('Match', matchSchema);

/** "15.3" style overs from a count of legal balls. */
export function oversString(balls) {
  return `${Math.floor(balls / 6)}.${balls % 6}`;
}

/** Shapes a match document into the exact payload the live-score UI needs (req 9). */
export function serializeMatch(match) {
  const m = typeof match.toObject === 'function' ? match.toObject() : match;
  return {
    id: m._id,
    status: m.status,
    battingTeam: m.battingTeam,
    bowlingTeam: m.bowlingTeam,
    runs: m.runs,
    wickets: m.wickets,
    overs: oversString(m.balls),
    totalOvers: m.totalOvers,
    batters: (m.batters || []).map((b) => ({
      name: b.name,
      runs: b.runs,
      balls: b.balls,
      onStrike: b.onStrike,
    })),
    bowler: {
      name: m.bowler?.name || '',
      overs: oversString(m.bowler?.balls || 0),
      runs: m.bowler?.runs || 0,
      wickets: m.bowler?.wickets || 0,
    },
    currentOver: m.currentOver || [],
    result: m.result,
    updatedAt: m.updatedAt,
  };
}
