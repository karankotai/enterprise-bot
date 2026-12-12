import { Router } from 'express';
import mongoose from 'mongoose';
import { Team } from '../models/Team.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';

const router = Router();

/** Fields an admin is allowed to mutate on a team document. */
const EDITABLE_FIELDS = [
  'name',
  'short',
  'captain',
  'headCoach',
  'homeGround',
  'titles',
  'wins',
  'losses',
  'points',
];
const NUMERIC_FIELDS = new Set(['titles', 'wins', 'losses', 'points']);

router.patch('/teams/:id', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(404).json({ error: 'team not found' });
    }

    const input = req.body || {};
    const updates = {};

    for (const field of EDITABLE_FIELDS) {
      if (!(field in input)) continue;
      const value = input[field];

      if (NUMERIC_FIELDS.has(field)) {
        const num = Number(value);
        if (!Number.isFinite(num) || num < 0) {
          return res
            .status(400)
            .json({ error: `${field} must be a non-negative number` });
        }
        updates[field] = num;
      } else {
        if (typeof value !== 'string' || !value.trim()) {
          return res
            .status(400)
            .json({ error: `${field} must be a non-empty string` });
        }
        updates[field] = value.trim();
      }
    }

    if (Object.keys(updates).length === 0) {
      return res
        .status(400)
        .json({ error: 'provide at least one updatable field', editableFields: EDITABLE_FIELDS });
    }

    // A single $set containing N fields issues ONE underlying write, which the
    // change stream later turns into ONE grouped notification (req 8).
    const team = await Team.findByIdAndUpdate(
      id,
      { $set: updates },
      { new: true, runValidators: true }
    );
    if (!team) {
      return res.status(404).json({ error: 'team not found' });
    }

    res.json({ team, updatedFields: Object.keys(updates) });
  } catch (err) {
    next(err);
  }
});

export default router;
