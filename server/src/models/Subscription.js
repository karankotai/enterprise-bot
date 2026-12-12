import mongoose from 'mongoose';

const subscriptionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    teamId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Team',
      required: true,
      index: true,
    },
    /**
     * Field-level filter (brownie req 10). An empty array means "notify me
     * about every field change" on the team.
     */
    fields: { type: [String], default: [] },
  },
  { timestamps: true }
);

// A user can hold at most one subscription per team.
subscriptionSchema.index({ userId: 1, teamId: 1 }, { unique: true });

export const Subscription = mongoose.model('Subscription', subscriptionSchema);
