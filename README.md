![Ember Job Search logo](ember-logo.webp)

# Ember Job Search

A self-contained web app for running a job search: track applications,
store tailored cover letters, record interviews and rejections (with
feedback), prepare for each interview with per-role prep workspaces,
keep your resume and documents in one place, maintain a list of target
employers, and see reports and analytics on how the search is going —
pipeline, pace, salary discipline against your own salary line,
channels, and the recurring reasons roles get passed on. One search box
at the top of the hub searches everything in it — applications, cover
letters, documents, target employers, interviews and interview prep —
with results grouped by type; choosing a result takes you straight to
the record it came from.

This is the standalone, give-away edition. It contains **no personal
data**: every name, example and placeholder in the code is generic, and
the criteria that drive the reports (salary floor, preferred locations,
job types, work mode, sweet-spot keywords, job boards) come from your
own settings, collected by the first-run setup wizard.

## The one requirement: Muse AI for the smart features

The hub runs in two modes:

- **Inside Muse** — the full app, including AI cover-letter
  generation, works out of the box; Muse provides the AI connection.
- **Standalone on your own machine** — everything works locally
  (applications, interviews, documents, targets, reports) with no
  account and no network. The **AI-powered features need a Muse AI
  connection**: automatic cover-letter generation and interview-prep
  drafting. Without a connection, those features return a clear message
  saying Muse AI is needed — they never crash, and you can still write
  letters and prepare for interviews yourself in the app.

To enable AI generation standalone, set an Anthropic API key before
starting the server:

```sh
ANTHROPIC_API_KEY=sk-ant-... bun run start
```

Optionally set `ANTHROPIC_MODEL` to choose the model (defaults to
`claude-sonnet-4-5`).

## Run it standalone (fresh machine)

You need [Bun](https://bun.sh) installed. Then:

```sh
git clone <this repo>
cd job-search-hub-standalone

# 1. Install the local runtime's dependencies (React + build tooling)
cd local
bun install

# 2. Build the web client into local/dist
bun run build

# 3. Start the app
bun run start
```

Open http://localhost:4173 — the setup wizard greets you on first run.
Your data lives in `local/job-search-hub.db` (SQLite), created on first
start; delete it to start over. Set `PORT` to change the port.

From the repo root, `bun run start` also works once the client is built
(it runs `local/server.ts`).

### How the standalone runtime works

The app itself (`client/`, `server/`) is written for the Muse
environment, where a small SDK provides the action runtime, database
and AI. The `local/` folder replaces exactly that layer — nothing else:

- `local/server.ts` — a Bun server (`Bun.serve` + `bun:sqlite`, no
  other dependencies) that serves the built client and answers the
  app's action calls (`POST /actions`) from its own SQLite database.
  It implements the same action contract as `server/src/actions.ts`,
  including the graceful Muse AI fallback for letter generation.
- `local/build.ts` — bundles the client with two shims:
  `local/shim-client.ts` (a fetch-based action client in place of the
  SDK client) and `local/shim-fields.ts` (runtime form-field props in
  place of the SDK's build-time macro).
- `local/package.json` — the only dependencies the standalone build
  needs. The root `package.json`'s `@hatch/space-sdk` file dependency
  exists only inside Muse and is **not** used by the local runtime.

## Run it inside Muse

Open the project as a TypeScript space in Muse. The runtime applies
the migrations in `drizzle/`, serves `client/`, and runs the actions in
`server/src/actions.ts` with Muse AI connected for letter generation.

```sh
bun install
bun run typecheck
bun run build
```

## First-run setup wizard

The first time anyone opens a fresh copy, a five-step wizard runs
before the main hub:

1. **Your details** — name, contact email, phone, location (used on
   cover letters).
2. **Job boards & networks** — the boards you search, their sites and
   your profile links. Reports match application URLs against these.
3. **Resume & documents** — paste (or pick a text file of) your resume,
   and register document links.
4. **Target employers** — employers you'd like to work for.
5. **Preferences** — salary floor, preferred locations, job types, work
   mode, and the sweet-spot keywords reports use to flag your
   strongest-fit roles.

Every step can be skipped, and the wizard can be re-run any time from
**Settings → Re-run the setup wizard**. Nothing is pre-filled with
anyone else's details — a fresh copy starts completely empty.

## Interview preparation

Every application carries its own preparation workspace (open an
application and choose **Prepare for interview**), built to be worked
through before you walk in:

- **What this role asks for** — the role's key requirements, in the
  employer's own terms. With a Muse AI connection you can draft this —
  plus the likely questions — straight from the saved job description;
  without one, write it yourself from the ad.
- **Likely questions & your answers** — the questions this role is
  likely to ask, each with space for your prepared answer and a real
  example behind it.
- **Anchor words** — three to five short words pointing at your
  strongest stories, to lean on when a question catches you off guard.
- **Practice run-through** — notes from rehearsing out loud: what you
  practised, where you stumbled, what to tighten.
- **Debrief** — after each interview, a debrief note saved against the
  interview record itself: what went well, what to practise next time.
  Debriefs also appear in the prep workspace of the linked application.

## Layout

- `client/src/` — the React app (`App.tsx`, `api.ts`, `theme.css`)
- `server/src/actions.ts` — the app's actions (Muse runtime)
- `server/src/schema.ts` — the database schema
- `drizzle/` — SQL migrations for the schema
- `local/` — the standalone runtime (server, client build, shims)
- `space.json` — the Muse space declaration

## Data & privacy

All data is stored locally (Muse's per-space `app.db`, or
`local/job-search-hub.db` standalone) and is never part of this
repository — both database files are git-ignored, along with build
output. The only network call the app ever makes on your behalf is the
optional Muse AI cover-letter generation described above.
