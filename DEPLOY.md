# Deployment and hosting guide

This guide covers the final `demo4/app` application. Local operation is verified by the test and smoke-check commands below. A public hosted release is not claimed until the team records and checks an actual deployment URL.

## Local server

```sh
npm ci
cp .env.example .env
npm run demo4:app
```

Open <http://127.0.0.1:3000>.

Required for first local sign-in:

- `INITIAL_GC_PASSWORD`: initial password for the seeded GC user.
- `SESSION_SECRET`: stable secret used to sign sessions. If omitted, sessions are invalidated on restart.

Choose one AI mode:

- `RFI_FAKE_AI=1` for an offline, deterministic classroom demonstration.
- `GEMINI_API_KEY` for live Gemini requests. `GEMINI_MODEL` can override the default model.

Optional:

- `EVAL_PASSWORD` enables the protected `/evaluation` report page.
- `HOST` and `PORT` change the local listener.

## Seed the demonstration

The seed command loads the provided daily logs and sample RFIs. It writes local runtime state under `demo4/app/data/state/`.

```sh
npm run demo4:seed -- --reset
```

`SEED_PASSWORD` sets the seed-only password. If it is omitted, the seed script uses its classroom default. Do not reuse that default on a public server.

## Vercel adapter

The repository includes `vercel.json`, `api/index.js`, and `demo4/app/vercelAdapter.js`. The serverless path expects Redis-compatible persistent storage and these server-side environment variables:

- `KV_REST_API_URL`
- `KV_REST_API_TOKEN`
- optional `RFIFY_REDIS_STATE_KEY` when multiple environments share one Redis database
- `SESSION_SECRET`
- `INITIAL_GC_PASSWORD`
- either `RFI_FAKE_AI=1` or `GEMINI_API_KEY`
- optional `GEMINI_MODEL` and `EVAL_PASSWORD`
- `BLOB_READ_WRITE_TOKEN` if file attachments must persist across serverless invocations

Do not expose passwords, API keys, or Redis tokens in client-side files or Git history. The current tree contains an adapter contract, but hosted persistence must be verified on the chosen platform before the deployment is considered ready.

## Release checks

Run these checks from a clean checkout:

```sh
npm ci
npm run validate-data
npm run intervals -- --check
npm run evaluate:team -- --check
npm test
RFI_FAKE_AI=1 INITIAL_GC_PASSWORD='replace-this-password' SESSION_SECRET='replace-this-with-a-long-random-secret' npm run demo4:app
```

Then verify in a browser:

1. GC sign-in works.
2. A subcontractor can submit an RFI.
3. The GC can review findings, request clarification, and route the RFI.
4. A design-team user can respond only after the correct handoff.
5. The status, current owner, notifications, and audit history survive a restart.
6. The Raken lookup shows the dated source row and does not imply that missing RFI records were supplied.
7. The deployment URL loads in an anonymous browser and does not expose evaluation data or secrets.

## Current hosting status

As of December 2, 2026, this repository has no GitHub deployment record and no repository homepage URL. The final hosted Demo 5 link is therefore pending. Add the verified URL to the root README and the final link audit only after the team successfully completes the release checks.
