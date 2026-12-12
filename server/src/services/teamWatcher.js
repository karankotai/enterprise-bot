import { Team, TEAM_FIELDS } from '../models/Team.js';
import { Subscription } from '../models/Subscription.js';
import { Notification } from '../models/Notification.js';
import { pushToUser } from '../realtime/socket.js';

/**
 * Turns a raw change-stream event on `teams` into the list of changed fields.
 *
 * - update: uses updateDescription.updatedFields (+ removedFields) so a single
 *   multi-field write yields ALL fields at once (req 8 grouping).
 * - replace: diffs the whitelist against the replacement document.
 */
function extractChanges(event) {
  if (event.operationType === 'update') {
    const updated = event.updateDescription?.updatedFields || {};
    const removed = event.updateDescription?.removedFields || [];
    const changes = [];

    for (const field of TEAM_FIELDS) {
      if (field in updated) changes.push({ field, value: updated[field] });
    }
    for (const field of removed) {
      if (TEAM_FIELDS.includes(field)) changes.push({ field, value: null });
    }
    return changes;
  }

  if (event.operationType === 'replace') {
    const doc = event.fullDocument || {};
    return TEAM_FIELDS.filter((f) => f in doc).map((f) => ({
      field: f,
      value: doc[f],
    }));
  }

  return [];
}

function formatValue(value) {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function buildMessage(label, changes) {
  return `${label} updated — ${changes
    .map((c) => `${c.field} → ${formatValue(c.value)}`)
    .join(', ')}`;
}

/**
 * Core fan-out: match the change against subscriptions, apply each
 * subscriber's field filter, and persist ONE grouped notification per
 * interested subscriber.
 *
 * Exported so it can be unit-tested and reused by the simulator/WS layer.
 * Returns the created notification documents.
 */
export async function processTeamChange(event) {
  const teamId = event.documentKey?._id;
  if (!teamId) return [];

  const changes = extractChanges(event);
  if (changes.length === 0) return [];

  const subscriptions = await Subscription.find({ teamId });
  if (subscriptions.length === 0) return [];

  const doc = event.fullDocument || {};
  const teamName = doc.name || 'Team';
  const teamShort = doc.short || '';
  const label = teamShort ? `${teamName} (${teamShort})` : teamName;

  const notifications = [];
  for (const sub of subscriptions) {
    // Empty field filter => every change. Otherwise only the followed fields,
    // so changes to other fields do NOT notify this user (req 10).
    const relevant =
      sub.fields.length === 0
        ? changes
        : changes.filter((c) => sub.fields.includes(c.field));

    if (relevant.length === 0) continue;

    notifications.push({
      userId: sub.userId,
      teamId,
      teamName,
      teamShort,
      changes: relevant,
      message: buildMessage(label, relevant),
      read: false,
    });
  }

  if (notifications.length === 0) return [];

  const inserted = await Notification.insertMany(notifications);

  // Every notification is persisted, then pushed live to any subscriber who
  // currently has a socket open. Offline users get it on next connect (replay).
  for (const notification of inserted) {
    pushToUser(notification.userId, {
      type: 'notification',
      notification: notification.toObject(),
    });
  }

  console.log(
    `[watcher] ${label} changed [${changes.map((c) => c.field).join(', ')}] -> ${inserted.length} notification(s)`
  );
  return inserted;
}

let changeStream = null;

/** Opens a change stream on the teams collection. Requires a replica set. */
export function startTeamWatcher() {
  changeStream = Team.watch([], { fullDocument: 'updateLookup' });

  changeStream.on('change', (event) => {
    processTeamChange(event).catch((err) =>
      console.error('[watcher] failed to process change', err)
    );
  });

  changeStream.on('error', (err) => {
    console.error(
      '[watcher] change stream error (is MongoDB running as a replica set?)',
      err.message
    );
  });

  console.log('[watcher] watching the teams collection for changes');
}

export async function stopTeamWatcher() {
  if (changeStream) {
    await changeStream.close();
    changeStream = null;
  }
}
