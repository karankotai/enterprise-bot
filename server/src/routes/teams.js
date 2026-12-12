import { Router } from 'express';
import { Team } from '../models/Team.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/', requireAuth, async (_req, res, next) => {
  try {
    const teams = await Team.find().sort({ name: 1 });
    res.json({ teams });
  } catch (err) {
    next(err);
  }
});

export default router;
