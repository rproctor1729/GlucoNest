# GlucoNest release test plan

GlucoNest is a browser-based self-tracking prototype. Use fabricated records for
all automated and manual QA. Never use live health data, Nightscout credentials
or an emergency phone call during testing. Automated checks do not establish
clinical safety, medical device status or regulatory compliance.

## Before merging a pull request

Use Node.js 24.15 or later in the Node 24 series (the version in `.node-version`)
and install from the lockfile:

```sh
npm ci
npm run typecheck
npm run lint
npm test
npm audit
npm audit --omit=dev
npm run build
npm run build:worker
node scripts/check-performance.mjs
npm run check:worker
npm run smoke:worker
npx playwright install chromium firefox webkit
npm run test:browser
```

On a supported Linux CI runner, `npx playwright install --with-deps chromium firefox webkit`
also installs the browser's system libraries. The browser suite then starts a
local-only **HTTPS** Wrangler server with the production static export. WebKit
applies the production CSP's `upgrade-insecure-requests` directive to loopback
assets, so an HTTP-only server would fail to load CSS, scripts and images.
Playwright accepts Wrangler's local self-signed certificate in its isolated
test contexts and Chromium test process (its service-worker loader does not
inherit the context setting). Deployed TLS verification and security headers
are unchanged. The suite does not call the live Worker, upload anything, or
access real browser storage. The test script can also use an installed compatible Chromium via
`PLAYWRIGHT_CHROMIUM_EXECUTABLE` if the normal browser download is unavailable.
The default is Playwright-managed browsers. If a sandbox lacks WebKit's system
libraries, run the verified subset explicitly with
`npm run test:browser -- --project=desktop --project=mobile --project=tablet --project=firefox`
and record WebKit as unverified; CI installs all three engines. Tests and reports
can contain only fabricated records, but keep generated reports out of Git.

GitHub Actions checks both the conventional Next build and the Cloudflare
`WORKERS_CI=1` build, the deployment dry run and the actual local Worker
response. It runs the browser tests in 375×812 (mobile touch emulation) and
1280×800 (desktop) Chromium projects, plus a 768×900 tablet accessibility project, desktop Firefox and a mobile WebKit project using an iPhone profile. The browser checks cover navigation,
first-use acknowledgement, the contact-only Hypo SOS safety gate (no call),
keyboard dismissal/focus, horizontal overflow on exercised pages, manual
glucose entry and reload, password-encrypted backup download and restoration
after explicit deletion, and offline reload after a controlled online load.
Rendered axe-core WCAG 2.0/2.1 A/AA scans cover all 12 published top-level
sections in both themes at 375, 768 and 1280 px (72 page scans), plus food,
fictional doctor profile and contact-only SOS dialogs in each theme/viewport.
The chart regression exercises the actual rendering with fabricated records:
separate lines for separated groups of readings, isolated dots, event details,
keyboard brush, period reset, unit switching, target visibility and matching
text-table rows.
The phase 8 browser checks also assert one responsive hero photo on first load,
intentional carousel navigation, minimum-sized header controls and a
scrollable onboarding and a non-overflowing My Day chart and custom-range view at 320px,
landscape settings and drawer scrolling, and an offline status that does not
cover the mobile navigation. The Worker export has a 200 KiB gzip budget for
unique initial JavaScript references; each hero image is at most 90 KiB.
These checks do not substitute for testing every page, Safari, or a physical device.

Phase 8 comparison against merged PR #31, on the local static Worker with a
fresh Chromium context at 375×812 and DPR 2:

| Metric | Before | Phase 8 |
| --- | ---: | ---: |
| Initial hero photo requests | 3 | 1 |
| Initial hero image body bytes | 677,130 | 44,566 |
| Initial unique JS references, gzip level 9 | 205,238 | 200,328 |

These are asset-size measurements, not a claim about real-world LCP or speed on
a particular phone or network. The 1080px variant is selected at higher pixel
requirements; the before/after photo comparison is for the stated viewport.


CI blocks high and critical npm audit findings. Review any dependency audit findings in context. Do not use
`npm audit fix --force` without reviewing breaking changes. In particular,
charting, runtime framework and medical-facing behavior require explicit
regression review when upgrading their libraries.

Use the [production release checklist](PRODUCTION_RELEASE_CHECKLIST.md) to record candidate-specific CI, real-device QA, human sign-off and rollback readiness before public promotion.

## After hosted preview

Wait for GitHub CI and Cloudflare Preview to pass, compare the deployed commit
to the reviewed PR, then inspect the preview on both Android Chrome and iOS
Safari. The exact build settings and headers are in
[CLOUDFLARE_DEPLOYMENT.md](CLOUDFLARE_DEPLOYMENT.md).

- [ ] Test navigation across all sections, including direct hash links and history.
- [ ] Check the homepage, charts, modal scrolling, dialogs and buttons at small
  widths, landscape orientation, larger text and reduced motion.
- [ ] Check both themes; review contrast and screen-reader labels on all sections.
- [ ] On a slow connection, verify loading feedback, initial responsiveness and
  absence of unexpected console errors. Measure performance separately.
- [ ] After a controlled online load, try offline reload. Do not treat the app
  as an offline emergency monitor.
- [ ] Create synthetic manual readings, meals, insulin records and activities.
  Reload and verify they persist; delete one and confirm it remains deleted.
- [ ] Verify sample records are labelled and not included in personal backups
  or doctor reports. Verify chart gaps, stale-data labels and units.
- [ ] Export an encrypted backup, verify it is not readable without its
  password, and restore it in a fresh test browser. Confirm that v3 includes
  logs, appointment questions, kit items and the saved target range, but not
  Nightscout credentials/readings, reminder schedules or display preferences.
- [ ] Test CSV import with valid and invalid fabricated rows.
- [ ] Use an isolated Nightscout test instance, or verify error states with a
  wrong URL; do not expose credentials in screenshots or logs.
- [ ] Confirm Hypo SOS only provides emergency contact access until clinical
  review is approved. Do not place a test emergency call.
- [ ] Test an in-app reminder; the app does not promise a background alarm.
- [ ] Verify the About page only contains consenting team entries, Privacy &
  terms and feedback information are accessible, and the disclaimer remains.

Record failed steps with exact browser, device, viewport and commit details.
Do not clear site data on a real user browser to troubleshoot deployment.

## Detailed manual feature checks

### My Day
- [ ] Greeting and date match the phone's local time; wording is supportive, with no "good/bad" labels.
- [ ] Statistics: switch Today, 7, 14, 30 days and a custom range. With a few manual readings you see "Readings in range" (share of readings) and a note that it is not continuous monitoring. With CGM data you see time in range, and GMI only for 14+ days with enough coverage. Withheld numbers show a reason.
- [ ] An invalid custom range (end before start, future start) shows a message and no numbers.
- [ ] Chart: the line stops at gaps with no readings; sparse manual readings appear as dots. Meal (M), insulin (I), activity (A) and low-treatment (L) markers appear, can be tapped or reached with Tab and Enter, and open their details. The "Logged events" buttons do the same.
- [ ] An old reading (over 30 minutes) is labelled as old and "not your current glucose", for manual and Nightscout sources.
- [ ] Today's summary shows entry counts and estimated carbs, never a total insulin dose, plus the "may not reflect everything" note.
- [ ] Quick actions: Log glucose / meal / insulin / activity open the matching Quick Log form; Food library and Doctor report navigate correctly.

### My Diabetes Timeline
- My Day shows a day-by-day timeline built from existing records; no second copy is stored.
- Day navigation (previous/next/date/Today) and event-type filters (`aria-pressed`) work by keyboard.
- Expand an event (`aria-expanded`); meals and insulin entries edit in Quick Log; notes edit inline; delete asks for confirmation.
- "Show in timeline" on a chart event opens that day and scrolls to the event.
- Sample records are labelled "Sample" and cannot be edited.
- Notes appear in encrypted/plain backups and restore without duplicates; "Delete all data" removes them.
- Check half-hour time zones (e.g. Asia/Kolkata): sensor readings group by local hour.

### Glucose Intelligence
- With fewer than 5 days of readings, My Day insights shows why no patterns appear (no guesses).
- Repeated lows/highs in a 3-hour window appear with "Why am I seeing this?" evidence and dates.
- Units follow the glucose unit setting; sample data never produces patterns.
- Wording contains no advice, no causes and no judgemental terms.

### Food observations
- Insights "Repeated meal observations" lists every food with 5+ usable entries, showing median and range plus the caveat note.
- Entries missing a reading before/after are reported as left out, never estimated.
- Food detail shows the library tip as a "General note" with a not-clinician-reviewed line.

### Appointment Companion
- Doctor Report shows "Appointment preparation"; add/remove questions; blanks, duplicates and the 30-question limit are refused with a message.
- Reload: questions persist. Corrupt stored value: inputs disabled, stored data untouched.
- Patterns, low-treatment count and in-period notes appear; sample data never does.
- Print preview: editing controls hidden, questions and points visible.
- "Delete all data" removes questions.

### Knowledge Assistant
- Hub landing: ask "what is a CGM" and get relevant lessons; results are announced to screen readers.
- Ask "how much insulin should I take": dose message shown, no number, lessons still listed.
- Ask "my friend is unconscious": emergency message with 112 and an Open Hypo SOS button.
- Network tab shows no request when asking a question.

### My Diabetes Kit
- T1D Essentials shows My Diabetes Kit; "Start with a general checklist" adds six generic items.
- Add item with/without a date; duplicates, invalid dates and 60+ items are refused with a message.
- Pack/unpack by keyboard; "x of y packed" updates; reload keeps state; corrupt value disables inputs.
- Dates in the past or within 30 days show wording that says to check the product, never "safe/unsafe".
- Delete all data removes the kit.

## Checks still requiring human review

- Slow-network performance on a physical phone, and actual TalkBack/VoiceOver use.
- Chromium, Safari and Firefox on real devices; home-screen installation and offline operation.
- Verify the feedback form does not send records to a remote service.
- Printing the doctor report and testing a real isolated Nightscout instance.
- Clinical and legal review (see `docs/LEGAL_CHECKLIST.md`).
