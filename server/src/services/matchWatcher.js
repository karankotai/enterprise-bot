import { Match, serializeMatch } from '../models/Match.js';
import { broadcast } from '../realtime/socket.js';

let changeStream = null;

/**
 * Watches the `matches` collection and broadcasts every change as a `score`
 * message (req 9). Any writer — the built-in simulator or a raw script — flows
 * through here, so the scorecard stays a pure MongoDB -> WebSocket pipeline.
 */
export function startMatchWatcher() {
  changeStream = Match.watch([], { fullDocument: 'updateLookup' });

  changeStream.on('change', (event) => {
    if (!event.fullDocument) return;
    broadcast({ type: 'score', match: serializeMatch(event.fullDocument) });
  });

  changeStream.on('error', (err) => {
    console.error(
      '[matchWatcher] change stream error (is MongoDB running as a replica set?)',
      err.message
    );
  });

  console.log('[matchWatcher] watching the matches collection for live scores');
}

export async function stopMatchWatcher() {
  if (changeStream) {
    await changeStream.close();
    changeStream = null;
  }
}
