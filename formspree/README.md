# AdPages Formspree Form Endpoint Checker

Local-only resource kit for agencies checking whether a Formspree-powered lead form is ready for campaign traffic.

This kit does not submit forms, does not call the Formspree API, does not verify dashboard settings, does not require API keys, and does not store live lead data. It reviews static HTML and produces a deterministic local report covering endpoint shape, method, field names, reply-to guidance, honeypot guidance, thank-you expectations, and campaign attribution fields.

Built by [AdPages from A1 Local](https://a1local.com.au/extensions/) as a free form-endpoint QA resource.

## What It Produces

- A static checker for Formspree form markup using the current `https://formspree.io/f/{form_id}` action shape and `POST` method expectation.
- A local report that separates pass/fail markup checks from items that still need Formspree dashboard or live-account confirmation.
- Guidance for `email` Reply-To behavior, `message` capture, optional `name` and `phone` context, hidden `subject` fields, campaign attribution fields, and `_gotcha` honeypot setup.
- A sample HTML fixture and expected JSON report for repeatable agency QA.
- A browser-console snippet for quickly spotting Formspree-like forms on a client page without submitting anything.

## Local Commands

```sh
npm --prefix integrations/formspree/adpages-form-endpoint-checker run check
npm --prefix integrations/formspree/adpages-form-endpoint-checker run smoke
```

## Useful For

- Pre-launch landing-page QA before paid traffic starts.
- Replacement-tool backlink outreach around broken or outdated form endpoint checkers.
- Agency handoff resources for clients using static sites, Webflow exports, Astro pages, or simple HTML forms.
- Resource-page pitches for local SEO, web design, and small business website launch checklists.

## Formspree Setup Notes

Formspree's public HTML examples use an action like `https://formspree.io/f/{form_id}` and `method="post"`. Form fields need `name` attributes so Formspree can capture them. A field named `email` is the current preferred Reply-To field, while fields like `name`, `phone`, `message`, and `subject` make notifications and downstream integrations easier to triage.

For spam reduction, this kit checks for a hidden `_gotcha` field. It also asks you to document thank-you redirect expectations in markup, but it cannot verify the actual Formspree dashboard redirect or domain restriction settings. Those remain manual checks until real account testing is added.

## Non-Destructive QA Rules

- Use fake lead details such as `qa@example.com`; do not paste real enquiries or client PII into fixtures.
- Keep the sample endpoint as a clearly labelled example until the Formspree dashboard owner approves one live submission.
- Redact the Formspree form id in public notes, screenshots, or downloadable examples.
- Treat a passing local report as static markup readiness only. Dashboard recipient, redirect, domain restriction, spam, and delivery checks still need live confirmation.
- Record the approved live test separately with the tested page URL, timestamp, expected fields, dashboard result, redirect result, and inbox result.

## Intended Publishing Position

Publish this as a free Formspree setup checklist, static endpoint QA fixture, or agency launch resource. It is not an official Formspree app, not a Formspree Marketplace submission, not a live endpoint tester, and not proof that email delivery works. Keep listings explicit that real dashboard checks and one approved test submission are still required before launch.

## Files

- `config/checks.json` defines endpoint, field, review, and scoring rules.
- `src/form-endpoint-checker.mjs` analyzes static form markup and builds the local report.
- `examples/sample-form.html` is a safe HTML fixture with no real endpoint testing.
- `examples/sample-result.json` is the deterministic expected output.
- `snippets/formspree-endpoint-review.js` gives a browser-console helper for client page review.
- `docs/setup-checklist.md` gives practical agency setup and QA steps.
- `PUBLISH_BLOCKERS.md` documents what must be done before claiming live endpoint testing or official integration status.
