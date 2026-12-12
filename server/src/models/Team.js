import mongoose from 'mongoose';

const teamSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true },
    short: { type: String, required: true, unique: true },
    captain: { type: String, default: '' },
    headCoach: { type: String, default: '' },
    homeGround: { type: String, default: '' },
    titles: { type: Number, default: 0 },
    wins: { type: Number, default: 0 },
    losses: { type: Number, default: 0 },
    points: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export const Team = mongoose.model('Team', teamSchema);
