# Publish Blockers

Current status: publishable only as a free Basin form QA resource, endpoint-shape checker, local HTML fixture, and implementation checklist. It is not ready to be marketed as a Basin app, official integration, webhook processor, Zapier connector, or live endpoint monitor.

## Must Stay Clear In Listings

- No live endpoint submissions.
- No Basin API calls.
- No OAuth or Basin account connection.
- No webhook ingestion or signature verification.
- No automatic Zapier, CRM, spreadsheet, Slack, or ad-platform writes.
- No guarantee that a client Basin dashboard endpoint, redirect, spam setting, Zapier key, or webhook is configured correctly until manually verified.

## Before Claiming A Real Integration

- Test against a real Basin account and at least one real form endpoint.
- Submit controlled test leads and verify they appear in the Basin dashboard.
- Validate the current Basin redirect, spam-protection, Zapier, and webhook behavior against current docs and account settings.
- Decide whether this will remain a local checker or become a live endpoint monitor.
- If network processing is added, implement authentication, secret handling, retry rules, rate limits, logging, privacy policy, deletion workflows, support, and abuse handling.
- Validate Basin brand, partner, marketplace, and listing requirements before using official integration language.
- Add screenshots or short videos showing a real setup and successful QA.

## Before Public Release As A Resource

- Replace sample domains and endpoint IDs in public screenshots.
- Add a landing page that explains the no-submit/no-API scope plainly.
- Include the local commands from `README.md`.
- Link to current Basin docs for endpoint setup, spam protection, Zapier, and webhooks.
