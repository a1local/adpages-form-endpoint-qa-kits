# Privacy

This kit is a local static-review resource. It does not make network calls, does not submit forms, does not call Basin, does not receive Basin webhooks, and does not require Basin API keys, Zapier keys, webhook signing secrets, OAuth credentials, cookies, or account tokens.

## Local Data Handling

- `examples/sample-form.html` contains synthetic fixture data only.
- `examples/sample-result.json` is generated from the local fixture.
- `src/form-endpoint-checker.mjs` reads local HTML/config input and returns a report in memory.
- `snippets/basin-hidden-fields.js` is an optional browser helper for adding hidden fields to a live page before normal form submission. It does not send data by itself.

## What To Check Before Public Use

- Replace sample client names, domains, contacts, and endpoint IDs in screenshots or tutorials.
- Do not paste real Basin API keys, Zapier API keys, webhook signing secrets, or respondent records into this kit.
- If this later becomes a live checker, add consent handling, deletion workflows, logging policy, data retention limits, secret storage, and abuse controls before processing real submissions.
