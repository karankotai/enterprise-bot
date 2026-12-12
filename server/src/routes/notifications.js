import { Router } from 'express';
import mongoose from 'mongoose';
import { Notification } from '../models/Notification.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

/**
 * List the caller's notifications, newest first.
 * ?unread=1 filters to unread only; ?limit caps the page size.
 */
router.get('/', requireAuth, async (req, res, next) => {
  try {
    const filter = { userId: req.user._id };
    if (req.query.unread === '1' || req.query.unread === 'true') {
      filter.read = false;
    }

    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);

    const [notifications, unreadCount] = await Promise.all([
      Notification.find(filter).sort({ createdAt: -1 }).limit(limit).lean(),
      Notification.countDocuments({ userId: req.user._id, read: false }),
    ]);

    res.json({ notifications, unreadCount });
  } catch (err) {
    next(err);
  }
});

/** Mark every unread notification of the caller as read. */
router.post('/read-all', requireAuth, async (req, res, next) => {
  try {
    const result = await Notification.updateMany(
      { userId: req.user._id, read: false },
      { $set: { read: true } }
    );
    res.json({ ok: true, modified: result.modifiedCount });
  } catch (err) {
    next(err);
  }
});

/** Mark a single notification as read. */
router.post('/:id/read', requireAuth, async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(404).json({ error: 'notification not found' });
    }

    const notification = await Notification.findOneAndUpdate(
      { _id: id, userId: req.user._id },
      { $set: { read: true } },
      { new: true }
    );
    if (!notification) {
      return res.status(404).json({ error: 'notification not found' });
    }

    res.json({ notification });
  } catch (err) {
    next(err);
  }
});

export default router;
