import { Router } from 'express';
import mongoose from 'mongoose';
import { Match, serializeMatch } from '../models/Match.js';
import { Team } from '../models/Team.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import {
  createLiveMatch,
  startSimulation,
  stopSimulation,
} from '../services/scoreSimulator.js';

const router = Router();

/** Recent matches, newest first. */
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const matches = await Match.find().sort({ createdAt: -1 }).limit(20).lean();
    res.json({ matches: matches.map(serializeMatch) });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(404).json({ error: 'match not found' });
    }
    const match = await Match.findById(id);
    if (!match) {
      return res.status(404).json({ error: 'match not found' });
    }
    res.json({ match: serializeMatch(match) });
  } catch (err) {
    next(err);
  }
});

/**
 * Start a new live match (admin). Defaults to the first two teams when no
 * teams are supplied, and kicks off the ball-by-ball simulator.
 */
router.post('/', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    let { teamAId, teamBId } = req.body || {};

    if (!teamAId || !teamBId) {
      const teams = await Team.find().sort({ name: 1 }).limit(2).lean();
      if (teams.length < 2) {
        return res.status(400).json({ error: 'at least two teams are required' });
      }
      teamAId = teamAId || teams[0]._id;
      teamBId = teamBId || teams[1]._id;
    }

    if (!mongoose.isValidObjectId(teamAId) || !mongoose.isValidObjectId(teamBId)) {
      return res.status(400).json({ error: 'teamAId and teamBId must be valid ids' });
    }

    const match = await createLiveMatch({ teamAId, teamBId });
    startSimulation(match._id);
    res.status(201).json({ match: serializeMatch(match) });
  } catch (err) {
    next(err);
  }
});

/** Stop the simulation and mark the match completed (admin). */
router.post('/:id/stop', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(404).json({ error: 'match not found' });
    }
    stopSimulation(id);
    const match = await Match.findByIdAndUpdate(
      id,
      { $set: { status: 'completed' } },
      { new: true }
    );
    if (!match) {
      return res.status(404).json({ error: 'match not found' });
    }
    res.json({ match: serializeMatch(match) });
  } catch (err) {
    next(err);
  }
});

export default router;
