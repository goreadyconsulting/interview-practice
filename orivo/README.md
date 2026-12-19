# Orivo

Orivo is an admissions interview pilot. It uses a React and TypeScript client with Supabase Auth, Postgres and private Storage. It lives alongside the [CV-based practice app](../README.md). Each app has its own entry point, dependencies and deployment. The sample workspace stores data in your browser.

## Run locally

From the repository root, use Node.js 24 and run the following commands.

```sh
cd orivo
npm ci
npm run check
npm test
npm run build
npm run preview
```

Open [the preview](http://127.0.0.1:4173/). A clean checkout runs in practice mode. Use fictional data. No cloud account is needed. After editing the source or settings, rebuild before serving the site again.

## Try the pilot

1. Open the overview to inspect fictional submissions. The account menu can reset this browser’s sample data.
2. Choose **Interviewee view** and **Prepare for interview**. Choose **Use test video without a camera** to try a moving test pattern and tone. Camera mode uses a real device only when requested.
3. Record an answer. Stop, replay, re-record if needed, then save. Exit and resume after saving. Complete or skip the remaining questions. At least one recorded response is required.
4. Return to **Reviewer view**. Open **Interviews**, find Maya Ellis and inspect the new submission. Record scores, evidence and a recommendation. The preview permits both sides of this exercise. Live reviews require a different reviewer.
5. Open **Analytics** or export the current list as CSV. The sample records include transcripts only. Recordings made in the preview stay in IndexedDB on this device until cleared.

## Live accounts

The website owner controls access to the site separately from Supabase. Sign-in links use `?login=reviewer` and `?login=interviewee`. The sign-in selector chooses an initial view. A confirmed account must belong to the institution or match a pending invitation. New users can own one institution each. The first administrator signs up, verifies the address, and creates an institution through **Manage workspaces**. Reviewer access is assigned under **Team** and can be removed there. All active staff in that institution can review all of its submissions. Existing signed video links can last up to ten minutes.

Reviewers create a question set and select it when creating an interview. Existing interviews retain their original questions. Send the copied sign-in link through the institution's approved channel to the assigned address. The app does not send invitation emails. Pending email addresses bind to a verified user ID on first access. A candidate may start until the deadline and finish a previously started interview afterwards. The submit action verifies recording metadata, commits the submission and reloads the server record before displaying the receipt.

## Connect Supabase

1. Use a project provisioned for Orivo. For a fresh project, run [db/install.sql](db/install.sql) once in a transaction. Existing Orivo projects already have these objects.
2. Copy [.env.example](.env.example) to `orivo/.env` or supply the three variables in your build environment.

| Variable | Value |
| --- | --- |
| `ORIVO_SUPABASE_URL` | HTTPS project URL |
| `ORIVO_SUPABASE_PUBLISHABLE_KEY` | Publishable browser key beginning with `sb_publishable_` |
| `ORIVO_STORAGE_LOCATION` | Actual storage location shown to the interviewee during consent |

3. Run `npm run build` from `orivo/`. The bundle includes these values. Never use a service-role key or secret. Keep local configuration out of Git.
4. Serve only the generated `orivo/dist/` over HTTPS or localhost. A commit here does not update the private Orivo deployment. The root GitHub Pages site continues to serve the CV-based practice app.

The private schema must remain outside the Data API. Direct access to application tables is denied. A single authenticated RPC checks each operation against the verified identity, membership, ownership and interview state. Storage policies apply only to the private bucket `orivo-responses`. Recheck any other storage policies in a shared project before adding a new bucket. The local tests use PGlite with minimal Auth and Storage fixtures. They do not send email, contact an external API or create live users.

## Release checks

- For email confirmation and recovery, allow the exact deployed origin with trailing slash and the recovery URL ending in `/?recovery=1`. Keep the existing shared project's primary Site URL intact. Use the same browser when opening confirmation links for PKCE. Test delivery with a non-team account and check custom SMTP before inviting external users.
- Give the intended participants access to the hosted site separately. Test two different verified email accounts on the target devices. Confirm a real upload, playback, removal of reviewer permissions and rejection of cross-workspace access.
- Confirm that the consent text matches the actual storage location. Confirm institutional approval for region, email, storage, data retention and candidate notices before a live pilot. Plan deletion of abandoned uploads and records. No automatic expiry is configured.
- Optional browser transcription can use a browser vendor’s speech service and depends on device support. Interviewees can decline. Questions are set by staff, with optional browser read-aloud. Follow-up suggestions are rule-based. All scores and recommendations are entered by reviewers.
- Responses have a 90-second recording limit and a 25 MB upload limit. Completed answers survive a disconnect. Unsaved answers remain in memory only. A partial transfer must be retried. The client requests all accessible records when it refreshes. Introduce server-side pagination and aggregate reports before high-volume roll-out.

## Metrics

Completion rate uses invitations created during the selected period as its denominator. The activity chart counts events by submission date and review date. Outstanding reviews are a snapshot across all periods. Average review hours are computed from submission to assessment. The rating excludes missing feedback. Suggestions use the current queue, including submissions waiting over 48 hours and upcoming deadlines.
