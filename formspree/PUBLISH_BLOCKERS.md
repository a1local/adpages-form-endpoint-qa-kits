# Publish Blockers

Current status: publishable only as a free Formspree setup resource, static HTML checker, and local QA fixture. It is not ready to be marketed as a live endpoint tester, official Formspree app, Formspree Marketplace listing, API connector, or email-delivery monitor.

## Must Stay Clear In Listings

- No live POST requests.
- No Formspree API calls.
- No OAuth or account connection.
- No dashboard verification.
- No email delivery guarantee.
- No automatic spam, redirect, rule, or domain-restriction configuration.
- No automatic CRM, spreadsheet, analytics, or ad-platform writes.

## Before Claiming A Real Integration

- Real Formspree account testing with at least one approved test form and endpoint.
- Evidence that the dashboard redirect, domain restriction, notification recipients, spam settings, and integration settings match the markup.
- A safe test-submission workflow that prevents accidental production leads, duplicate submissions, and quota waste.
- Authentication, secret handling, retry rules, logging, deletion workflows, and abuse controls if any network processing is introduced.
- Security review, privacy policy, terms, support workflow, and versioned release notes.
- Brand and listing review before using Formspree marketplace, partner, or official integration language.

## Before Public Release As A Resource

- Replace fictional sample URLs and campaign names if used in public screenshots.
- Add a short landing page that says the kit is static and local-only.
- Include the local commands from `README.md`.
- Link to the official Formspree docs used for endpoint, Reply-To, honeypot, special fields, and thank-you redirect guidance.
- Keep the first public version framed as an agency QA checklist until real dashboard/live-submission evidence exists.
