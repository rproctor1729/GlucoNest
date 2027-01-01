# Production release checklist

This is a release gate for **GlucoNest's browser-only, educational self-tracking
prototype**, not a clinical or regulatory certification. Do not release merely
because automated tests pass. Review the [legal and clinical checklist](LEGAL_CHECKLIST.md)
and [detailed test plan](RELEASE_TEST_PLAN.md).

## 1. Candidate and CI (release owner)

Record these against a single candidate commit, not just a branch name:

- [ ] Candidate PR and commit SHA: __________________
- [ ] GitHub CI green for that SHA, including lockfile install, high/critical
  npm audit gate, typecheck, lint, unit tests, both production builds, asset
  budget, Wrangler dry run and local HTTP smoke checks.
- [ ] Chromium desktop/mobile/tablet, Firefox desktop and mobile WebKit
  projects green. WebKit is an engine-level compatibility check, not a real
  iPhone or Safari release certification.
- [ ] Production dependency audit reviewed; no forced peer dependency
  overrides or unreviewed breaking upgrades. Current chart migration is
  covered by tests of rendered gaps, isolated points, units, text alternative,
  events, brush navigation, and target visibility.
- [ ] All identified accessibility defects resolved or recorded with owner,
  severity, workaround and review date. Automated axe tests do not cover all
  accessibility requirements. A blocked or failed check is not a pass.
- [ ] Verify the public feedback contact address is configured and monitored.
  It is the only supported public build-time configuration; never add secrets
  or personal health records to the static bundle.

## 2. Preview and real-device review (QA owner)

Use only fabricated records in a fresh test profile; do not use a production
user's local storage, Nightscout credential, or contact an emergency service.

- [ ] Cloudflare preview corresponds to the candidate SHA and uses the
  [checked-in configuration](CLOUDFLARE_DEPLOYMENT.md).
- [ ] Real Android Chrome and iPhone Safari: first use, navigation, landscape,
  large text, reduced motion, scrolling, keyboard and screen reader (TalkBack /
  VoiceOver). Confirm emergency contact-only dialog remains reachable.
- [ ] Test home-screen installation, controlled offline reload and recovery
  after connectivity returns. Do not treat the app as an offline alarm/monitor.
- [ ] Verify manual records, chart and report display, events and sample-data
  exclusions; test printing/export on real devices.
- [ ] Verify password-protected download, wrong password handling, restore
  and typed deletion using disposable test records.
- [ ] Test CSV import and the read-only Nightscout connection against an
  isolated authorized test instance; disconnect and reload without retaining
  its credentials. No details about real credentials in reports.
- [ ] Verify privacy/terms and feedback access, stock/demo labels, consented
  profiles only, HTTPS and production response headers.
- [ ] Measure performance on a real phone and weak network. Compare against
  asset budgets; do not infer LCP or responsiveness from bundle size alone.

## 3. Human sign-off before public promotion (release owner)

- [ ] Qualified clinician reviews knowledge content and the safety boundary.
  Hypo SOS's clinical workflow remains disabled unless the separately documented
  review requirements are met.
- [ ] Qualified legal/regulatory/privacy reviewer approves intended scope and
  public notices, licensing, consent and jurisdictional obligations.
- [ ] Confirm consent and attribution records; verify source links and copy.
- [ ] Confirm owner, feedback/safety escalation process and documented
  prototype limitations. No medical-device, diagnostic or dosing claim is
  inferred from this checklist.

Record reviewers, dates, candidate SHA and any unresolved issues in a private
release record; do not publish personal details or credentials in GitHub.

## 4. Production deployment and rollback (authorized release owner only)

- [ ] Before merge/deploy, record the previous known-good Cloudflare deployment
  and Git commit, verify preview, and decide who can stop/revert rollout.
- [ ] Authorize the intended merge and Cloudflare deployment explicitly.
  GitHub Actions checks do not deploy and are not proof that Cloudflare
  published the candidate.
- [ ] Once deployed, verify the active commit, HTTPS/security headers, static
  assets, direct hash links, no runtime image optimizer requests, and a 404
  for a deliberately nonexistent asset.
- [ ] Repeat contact-only SOS, a synthetic manual record, encrypted backup,
  offline reload and report smoke checks in an isolated test browser. Monitor
  user-reported errors, rather than enabling new tracking of personal data.
- [ ] If critical safety, privacy, data-loss, rendering or deployment failures
  occur, halt rollout and use the Cloudflare deployment history to restore the
  recorded known-good release. Verify that release and document the incident.
  For persistent browser loading problems prefer the app's reload/recovery
  path: **never clear a real user's storage, force-delete their records or
  restore an old backup on their behalf**. An application rollback does not
  restore local data and a backup may contain sensitive health information.

| Sign-off | Owner | Date / evidence |
| --- | --- | --- |
| Engineering CI and candidate verification | | |
| Device and accessibility review | | |
| Clinical review | | |
| Legal/privacy review | | |
| Authorized deployment and rollback readiness | | |
