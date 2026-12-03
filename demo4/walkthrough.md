# Final live walkthrough

This walkthrough uses the final role-based Demo 4 application as Demo 5. It does not depend on an old practice recording.

## Prepare the local demo

```sh
npm ci
cp .env.example .env
npm run demo4:seed -- --reset
npm run demo4:app
```

Use a private `SEED_PASSWORD` or the same local-only seed password for each seeded user. Open <http://127.0.0.1:3000>.

## Suggested flow

1. Sign in as the GC and open the RFI list. Point out current status, owner, open AI findings, and the human decision controls.
2. Open one seeded RFI with a linked daily-log source. Show the dated evidence and explain that the system does not invent the contents of drawings, submittals, inspections, or missing RFI records.
3. Request clarification from the subcontractor. Sign out and sign in as that subcontractor to show the request and submit a reply.
4. Return as the GC, review the reply and AI findings, then route the RFI to the correct design-team company.
5. Sign in as the design-team user, open the routed case, and record a response. Show that the status and current owner update for every role.
6. Return to the GC view and show the action history, notifications, and final answered status.

Use `RFI_FAKE_AI=1` for a repeatable class demonstration. If the team chooses live Gemini mode, test the exact deployment and input in advance and keep the human review explanation in the presentation.

## Claims to avoid

- Do not say the system proved a 20% reduction. The reported initial comparison was 9.7% faster than manual and used a small task sample.
- Do not call the team-created cases real project RFIs.
- Do not describe a Raken mention as a complete RFI record when that RFI file was not supplied.
- Do not say the public application is deployed until the final URL passes the release checks in [`../DEPLOY.md`](../DEPLOY.md).
