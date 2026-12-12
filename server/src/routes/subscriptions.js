import { Router } from 'express';
import mongoose from 'mongoose';
import { Subscription } from '../models/Subscription.js';
import { Team, TEAM_FIELDS } from '../models/Team.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

function shape(sub) {
  return { team: sub.teamId, fields: sub.fields, createdAt: sub.createdAt };
}

/** List the caller's subscriptions with the referenced team populated. */
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const subs = await Subscription.find({ userId: req.user._id })
      .populate('teamId')
      .sort({ createdAt: 1 });
    res.json({ subscriptions: subs.map(shape) });
  } catch (err) {
    next(err);
  }
});

/**
 * Subscribe to a team, or update the field filter of an existing subscription.
 * `fields` is optional; an empty/omitted array means "all fields".
 */
router.post('/', requireAuth, async (req, res, next) => {
  try {
    const { teamId, fields } = req.body || {};

    if (!teamId || !mongoose.isValidObjectId(teamId)) {
      return res.status(400).json({ error: 'a valid teamId is required' });
    }

    const team = await Team.findById(teamId);
    if (!team) {
      return res.status(404).json({ error: 'team not found' });
    }

    let normalizedFields = [];
    if (fields !== undefined) {
      if (!Array.isArray(fields)) {
        return res.status(400).json({ error: 'fields must be an array' });
      }
      const invalid = fields.filter((f) => !TEAM_FIELDS.includes(f));
      if (invalid.length > 0) {
        return res
          .status(400)
          .json({ error: `unknown fields: ${invalid.join(', ')}`, allowedFields: TEAM_FIELDS });
      }
      normalizedFields = [...new Set(fields)];
    }

    const existing = await Subscription.findOne({
      userId: req.user._id,
      teamId,
    });

    const sub = await Subscription.findOneAndUpdate(
      { userId: req.user._id, teamId },
      { $set: { fields: normalizedFields } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    ).populate('teamId');

    res.status(existing ? 200 : 201).json({ subscription: shape(sub) });
  } catch (err) {
    next(err);
  }
});

router.delete('/:teamId', requireAuth, async (req, res, next) => {
  try {
    const { teamId } = req.params;
    if (!mongoose.isValidObjectId(teamId)) {
      return res.status(400).json({ error: 'a valid teamId is required' });
    }

    const result = await Subscription.deleteOne({
      userId: req.user._id,
      teamId,
    });
    if (result.deletedCount === 0) {
      return res.status(404).json({ error: 'subscription not found' });
    }

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
