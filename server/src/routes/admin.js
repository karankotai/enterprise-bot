import { Router } from 'express';
import mongoose from 'mongoose';
import { Team, TEAM_FIELDS, TEAM_NUMERIC_FIELDS } from '../models/Team.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';

const router = Router();

router.patch('/teams/:id', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(404).json({ error: 'team not found' });
    }

    const input = req.body || {};
    const updates = {};

    for (const field of TEAM_FIELDS) {
      if (!(field in input)) continue;
      const value = input[field];

      if (TEAM_NUMERIC_FIELDS.has(field)) {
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
        .json({ error: 'provide at least one updatable field', editableFields: TEAM_FIELDS });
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
