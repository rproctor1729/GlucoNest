# Saathweft

Saathweft is a browser-based Type-1 diabetes companion prototype. It is an educational and self-tracking tool, not a medical device, alarm, or substitute for clinical care.

## Local development

1. Use Node.js 24.15 or later in the Node 24 series (see `.node-version`).
2. Run `npm ci`.
3. Optionally copy `.env.example` to `.env.local` and set `NEXT_PUBLIC_FEEDBACK_EMAIL` to a public feedback contact address.
4. Run `npm run dev`.

The optional feedback email is public browser configuration; do not put secrets in `NEXT_PUBLIC_*` variables.

## Validation

- `npm run typecheck`
- `npm run lint`
- `npm test`
- `npm run build`

The GitHub Actions workflow runs the same checks for pull requests and pushes to the main branch. It also builds and smoke-tests the Cloudflare static asset output without deploying, and runs desktop and mobile Chromium tests for the main recording, backup, navigation and safety flows. See the [release test plan](docs/RELEASE_TEST_PLAN.md) for browser setup and manual QA.

## Personal data tools

- Import CSV readings from the Devices & Data Sources section. Files must include a recognizable timestamp (or date) and glucose/value column; optional units may be `mg/dL` or `mmol/L`. CSV data is parsed locally and invalid rows are reported before import.
- Create a 14-, 30-, or 90-day reading summary in Doctor report and use the browser's print dialog to save it as PDF. The report uses the saved target range and available, dated readings from the active personal data source.
- **Privacy & Data** (`/#privacy`) exports backups (format version 3, password-encrypted by default with AES-256-GCM via the Web Crypto API; plaintext requires explicit confirmation), restores version 1, 2 and 3 backups with validation and duplicate detection, and deletes all personal data after typed confirmation. Appointment questions, kit entries and the saved target range are included in v3. Sample records, Nightscout credentials or readings, reminder schedules and display preferences are never exported. A forgotten backup password cannot be recovered. Pre-restore safety copies are always encrypted and require a separate password, or may be explicitly skipped.
- There is no cross-device caregiver-sharing feature. Health data is not placed in shareable URLs.

The interface currently provides language selection and translations for key navigation, onboarding, and dashboard labels in English, Hindi, Tamil, Kannada, and Telugu; some detailed sections remain in English.

## Hosting and privacy

The app stores user-entered records in browser local storage. Browser storage is unencrypted and can be cleared by the user or browser. JSON backups may contain sensitive health information; keep them private. Nightscout readings and credentials are only held in memory and are not included in backups. The service worker caches the app shell and static assets for offline access; it does not cache API responses.

The Next.js server and Cloudflare static export share the response policy in `security-headers.mjs`. The Worker build emits `out/_headers` from that policy; verify the actual response headers after deployment. Review the CSP if adding a new external integration. The current policy allows HTTPS connections to user-selected Nightscout hosts.

Nightscout status (Devices & Data Sources) shows connection state, last successful sync, latest reading time, data freshness (current up to 10 minutes, delayed up to 30, otherwise labelled as an old reading), available history and anything set aside (duplicates, invalid values, missing or future timestamps, out-of-order responses). Readings dated more than 5 minutes ahead of the device clock are ignored. Sample readings never replace missing personal readings.

My Day shows a time-based greeting, the latest available reading with its source and freshness, selectable statistics (Today, 7, 14, 30 days, custom), a glucose chart with meal, insulin, activity and low-treatment markers, what you have logged today, and shortcuts into Quick Log. Statistics follow data-sufficiency rules (see `src/lib/metrics/periodStats.ts`): time in range needs at least 70% coverage, GMI needs 14+ days, and manual readings are shown as a share of recorded readings instead. The chart never draws across gaps in the data.

Hypo SOS currently provides emergency contact access only. Its guided workflow and wall-clock recheck timer remain disabled until a qualified clinician explicitly approves the content and supplies a reviewer name and review date in `src/data/hypoSos.ts`. The separate timer implementation is retained for that review; it is not a background emergency monitor.

Offline mode is not a real-time glucose monitor. Emergency response should use the user's existing CGM alerts and care plan.

## Interface and navigation

The root page introduces Saathweft; the daily workspace starts at `/#my-day`. Each tool has a shareable section hash, including `/#quick-log`, `/#food-library`, `/#insights`, and `/#devices`. Browser back/forward restores the selected section. The T1D Knowledge Hub at `/#knowledge-hub` includes searchable lessons and practical guides with shareable topic, category and guide links. The former `/#learn-community` address opens the Hub.

The responsive workspace uses persistent desktop navigation and mobile quick navigation. Tool bundles load on demand. The T1D Knowledge Hub at `/#knowledge-hub` includes searchable lessons and practical guides with shareable topic, category and guide links. The former `/#learn-community` address opens the Hub. Dialogs support keyboard focus containment and restore focus to their trigger; dismissible dialogs support Escape. Reduced-motion preferences are respected.

Photography is bundled locally under `public/images`; source references are in `public/images/SOURCES.md`. No remote photo requests are needed at runtime. The home carousel uses real diabetes-care photography. Actual glucose readings and their freshness appear in My Day.

## Release checks

Run the validation commands above before deployment. For a conventional Node.js host, run `npm run build` followed by `npm start`. For Cloudflare, use the [Worker deployment guide](docs/CLOUDFLARE_DEPLOYMENT.md). Development uses `.next-dev`; production builds and `npm start` use `.next`, so a production build cannot replace a running development server's bundles. Service-worker registration is enabled only in production. Development automatically unregisters an existing GlucoNest worker, clears only GlucoNest shell caches, and reloads once if the page was controlled by that worker. This preserves local health records and preferences. Serve over HTTPS for offline support and review browser-storage, Nightscout CORS, and notification behavior on the deployment host. The app remains a local self-tracking tool; a successful build does not establish clinical or regulatory validation.

For a second development preview, use a separate output directory so it cannot invalidate the primary server's chunks:

```powershell
$env:GLUCONEST_PREVIEW = '1'
npm run dev -- --port 3003
```

The preview uses `.next-preview`; the main development server uses `.next-dev`. Do not start two development servers against the same output directory. If a running page references a missing chunk after a server restart or deployment, its error boundary offers **Reload app**, which fetches a new runtime while preserving the current section hash and local records.


## Hero carousel

The home-page carousel adapts the supplied React Bits Carousel with its spring-based tilt transition and momentum drag handling. It keeps the local real-photography slides, uses responsive portrait sizing on mobile, and supports autoplay, keyboard navigation, pause/play, and reduced motion. Existing Lucide icons replace the reference's separate icon dependencies.

React Bits attribution and the applicable license are retained in [licenses/react-bits.txt](licenses/react-bits.txt). The carousel is integrated as part of this application.

## Recent correctness updates

- Time in range counts each reading once when readings are too far apart for time-weighted estimation.
- The current reading is selected by timestamp rather than array position.
- Sample meals and insulin entries are hidden when personal entries exist, without changing saved data.
- The optional hypo-timer chime resumes its audio context when possible, closes it after playback, and stops when the modal closes.

### My Diabetes Timeline
A chronological day view inside My Day, derived from your meals, insulin entries, activity, readings and contextual notes. Notes are stored locally and included in backups. The timeline only shows what you recorded; it does not interpret it.

### Glucose Intelligence (patterns)
`src/lib/insights/` finds repeated patterns (readings below/above your range in the same time window, high variability, data gaps) with deterministic rules. Every observation shows its evidence ("Why am I seeing this?"), needs at least 5 days of readings, ignores sample data, and never gives dose, food or treatment advice.

### Food observations
`src/lib/food/personalResponse.ts` summarises your own logged meals against your own readings (median and full range, entries used and skipped). Foods are never rated or labelled, and the wording never claims a cause or predicts a reading. Library tips are shown as general, non-clinician-reviewed notes.

### Appointment Companion
The Doctor Report now includes "Appointment preparation": your own questions (stored only on this device, up to 30, removed by "Delete all data"), the pattern observations from Glucose Intelligence for the report period, low-treatment count, and notes you recorded. It prints with the report and gives no treatment advice. Questions are included in v3 backups.

### Knowledge Assistant
The Knowledge Hub landing page has "Ask the Knowledge Hub": a local, deterministic question box (`src/lib/knowledgeAssistant.ts`) that ranks existing lessons for a question. Nothing is sent anywhere. Emergency wording shows emergency help and a Hypo SOS button first; dose or ratio requests are declined with a pointer to the care team. Learning paths and the Insulin Explorer already existed and are unchanged.

### My Diabetes Kit
T1D Essentials starts with a personal packing checklist (`src/lib/kit/kit.ts`): generic starter items, your own items, optional date-on-label reminders (soon = within 30 days). Stored only on this device, removed by "Delete all data". GlucoNest makes no storage, stability, price or stock claims. `scripts/test-community-safety.cjs` guards the doctors and store listings against rankings, ratings, prices and stock.
