# IPL Team Updates — Real-time Notification Service

A full-stack app where users subscribe to their favourite IPL team and get
notified in real time whenever that team's document changes in MongoDB — even
when the change is made directly in the database with a script or `mongosh`.
It also ships a live match scorecard streamed over WebSocket.

- **Backend:** Node.js (ESM) + Express + Mongoose + `ws`, backed by MongoDB
  **change streams**.
- **Frontend:** Vite + React single-page app.

---

## How it works

The core idea: instead of notifying only when a change goes through the API, the
server **taps MongoDB's oplog with a change stream**. Every write to the `teams`
collection — from the admin API, from a script, or from `mongosh` — is observed
by [teamWatcher.js](server/src/services/teamWatcher.js), matched against the
subscribers of that team, and turned into notifications.

For each change the watcher:

1. Extracts the changed fields (a single multi-field `$set` yields **all** of
   them at once → **one grouped notification**, req 8).
2. Fans out to the team's subscribers, applying each subscriber's
   **field filter** so changes to other fields do not notify them (req 10).
3. Persists one notification per interested subscriber (req 5).
4. Pushes it live over WebSocket if the subscriber is online (req 4). Offline
   users get it on next login — unread notifications are **replayed on connect**.

Because change streams require a replica set, MongoDB runs as a **single-node
replica set** (`rs0`) via Docker Compose.

The **live scorecard** works the same way: a ball-by-ball simulator writes one
delivery at a time into the `matches` collection, and a change stream broadcasts
each update as a `score` message. Any writer flows through the same pipeline.

```
                         ┌─────────────── MongoDB (replica set rs0) ───────────────┐
  admin API / mongosh ──▶│  teams collection  ──change stream──▶ teamWatcher       │
  score simulator ──────▶│  matches collection ──change stream──▶ matchWatcher      │
                         └──────────────────────────────┬──────────────────────────┘
                                                         │ persists Notification
                                                         ▼
                                       WebSocket server (userId → sockets)
                                                         │  push live / replay unread
                                                         ▼
                                                  React dashboard
```

---

## Prerequisites

- **Docker** (for MongoDB) — the compose file runs Mongo as a replica set.
- **Node.js 18+** and npm.

---

## Getting started

```bash
# 1) Start MongoDB (single-node replica set, change streams ready)
docker compose up -d

# 2) Backend
cd server
cp .env.example .env          # sensible defaults, no edits needed
npm install
npm run seed                  # 10 IPL teams + the admin user
npm run dev                   # http://localhost:4000

# 3) Frontend (new terminal)
cd web
npm install
npm run dev                   # http://localhost:5173
```

Open <http://localhost:5173>, sign up a user, and follow a team. To watch a
notification arrive, change that team from another terminal:

```bash
# Directly in MongoDB — proves req 7 end-to-end
docker exec -it ipl-mongo mongosh ipl_notify --eval \
  'db.teams.updateOne({short:"MI"}, {$set:{points: 99, captain: "New Captain"}})'
```

**Credentials**

| Account | Username | Password   | Role  |
| ------- | -------- | ---------- | ----- |
| Admin   | `admin`  | `admin123` | admin |

New accounts can register from the signup screen (role `user`).

---

## API

All endpoints are under `/api`. Authenticated routes expect a
`Authorization: Bearer <token>` header.

| Method   | Path                        | Auth  | Description                                             |
| -------- | --------------------------- | ----- | ------------------------------------------------------- |
| `POST`   | `/auth/register`            | –     | Create a user, returns a token                          |
| `POST`   | `/auth/login`               | –     | Log in, returns a token                                 |
| `GET`    | `/auth/me`                  | user  | Current user                                            |
| `GET`    | `/teams`                    | user  | List the 10 teams                                       |
| `PATCH`  | `/admin/teams/:id`          | admin | Update team fields (one grouped change)                 |
| `GET`    | `/subscriptions`            | user  | List my subscriptions                                   |
| `POST`   | `/subscriptions`            | user  | Subscribe to a team (optional `fields[]` filter)        |
| `DELETE` | `/subscriptions/:teamId`    | user  | Unsubscribe                                             |
| `GET`    | `/notifications`            | user  | My notifications (`?unread=1`, `?limit=`)               |
| `POST`   | `/notifications/read-all`   | user  | Mark all my notifications as read                       |
| `POST`   | `/notifications/:id/read`   | user  | Mark one notification as read                           |
| `GET`    | `/matches`                  | user  | Recent matches (serialized for the scorecard)           |
| `POST`   | `/matches`                  | admin | Start a new live match + simulator                      |
| `POST`   | `/matches/:id/stop`         | admin | Stop the simulator, mark the match completed            |

### WebSocket

Connect to `ws://localhost:4000/ws?token=<JWT>` (the Vite dev server proxies
`/ws`). Message types:

| Type           | Payload                          | Meaning                                    |
| -------------- | -------------------------------- | ------------------------------------------ |
| `connected`    | `{ userId }`                     | Handshake accepted                         |
| `notification` | `{ notification }`               | A live team update for this user           |
| `replay`       | `{ notifications[] }`            | Unread notifications, sent on connect      |
| `score`        | `{ match }`                      | A live match score update (broadcast)      |

The `score.match` payload contains everything req 9 asks for: batting/bowling
teams, `runs`/`wickets`, `overs` (`"15.3"`) and `totalOvers`, the two current
`batters` (name, runs, balls, `onStrike`), the current `bowler`
(overs/runs/wickets), and the `currentOver` ball labels (e.g. `["1","4","W","•"]`).

---

## Testing

An integration test drives the change stream with **raw MongoDB writes** and
asserts grouping + field filtering. It uses an isolated database
(`ipl_notify_test`) and drops it afterwards, so it is safe to run with the API
server up or down:

```bash
cd server && npm test
```

---

## Project layout

```
server/
  src/
    config/        env + mongo connection
    models/        Team, User, Subscription, Notification, Match
    middleware/    JWT auth (requireAuth / requireAdmin)
    routes/        auth, teams, admin, subscriptions, notifications, matches
    services/      teamWatcher, matchWatcher, scoreSimulator
    realtime/      WebSocket server + connection registry
    scripts/       seed
  test/            change-stream integration test
web/               Vite + React dashboard
docker-compose.yml single-node MongoDB replica set
```

## Requirement coverage

| #    | Requirement                       | Where                                                |
| ---- | --------------------------------- | ---------------------------------------------------- |
| 1    | Token-based register / login      | `routes/auth.js`, `utils/jwt.js`                     |
| 2    | 10 IPL teams in MongoDB           | `scripts/seed.js`, `models/Team.js`                  |
| 3    | Subscriptions survive restarts    | `models/Subscription.js` (persisted collection)      |
| 4    | Real-time push on change          | `realtime/socket.js`, `services/teamWatcher.js`      |
| 5    | Saved notifications + replay      | `models/Notification.js`, replay on WS connect       |
| 6    | Read state + mark-all-read        | `routes/notifications.js`                            |
| 7    | Direct DB writes also notify      | MongoDB change stream in `services/teamWatcher.js`   |
| 8    | Multi-field = one grouped notice  | `extractChanges()` in `services/teamWatcher.js`      |
| 9    | Live scorecard WebSocket          | `services/scoreSimulator.js`, `matchWatcher.js`      |
| 10   | Field-level subscriptions         | `Subscription.fields` + filter in `teamWatcher.js`   |
