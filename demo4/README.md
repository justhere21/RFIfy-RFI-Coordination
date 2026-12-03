# Demo 4 and final Demo 5 application

Demo 4 combines role-based handoffs, AI-assisted pre-routing review, human approval gates, notifications, and source-record lookup. Demo 5 is the final live demonstration of this culminating application.

## Run locally

```sh
npm ci
cp .env.example .env
npm run demo4:app
```

Open <http://127.0.0.1:3000>. Set `INITIAL_GC_PASSWORD` before the first start. Set `RFI_FAKE_AI=1` for a repeatable offline demonstration, or provide `GEMINI_API_KEY` for live reviews.

## Workflow

1. A subcontractor submits an RFI.
2. RFIfy checks the submission and suggests findings and a reviewer.
3. The GC reviews the evidence, requests clarification when needed, and decides whether to route the RFI.
4. The design team responds after the GC handoff.
5. Status, owner, notifications, attachments, and actions remain visible to the appropriate roles.

The AI does not approve contractual, design, cost, schedule, or safety decisions.

## Raken-derived evidence

The two supplied periods combine into:

- 40 daily-log dates;
- 89 work-log rows;
- 12 note rows;
- 25 annotated coordination events.

The merged source files are:

- [`raken_daily_logs_all.json`](raken_daily_logs_all.json)
- [`raken_work_logs_all.csv`](raken_work_logs_all.csv)
- [`raken_notes_all.csv`](raken_notes_all.csv)
- [`raken_daily_weather_all.csv`](raken_daily_weather_all.csv)
- [`coordination_events_all.csv`](coordination_events_all.csv)

Build scripts and schemas remain versioned with the exports. The field logs mention specific RFIs, ASIs, and coordination events, but the complete underlying RFI files were not supplied. The app must present those mentions as source evidence, not as complete case histories.

## Evaluation sets

`demo4/app/data/eval/` contains an eight-case log-linked test set and a 25-case benchmark with a draft answer key. `demo4/app/data/eval-state/` keeps their saved evaluation state separate from the live demonstration state.

The final paper's timing comparison reported 238 seconds manually, 215 seconds in RFIfy, and 184 seconds with a general-purpose LLM. RFIfy's improvement over manual was 9.7%, below the 20% target. The repository does not establish that these timings generalize to a full construction RFI cycle.

## Hosting

Local state is file-backed. The serverless adapter expects Redis-compatible persistent storage. See [`../DEPLOY.md`](../DEPLOY.md). No public Demo 5 URL is verified in this repository yet.
