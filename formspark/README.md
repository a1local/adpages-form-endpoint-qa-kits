# AdPages Formspark Form Endpoint Checker

Dependency-light Formspark form QA kit for agencies and marketers who need to confirm that a static lead form is wired safely before client traffic goes live.

This is a manual resource kit, not a Formspark app. It does not submit to Formspark, does not call the Formspark API, does not use OAuth, does not create webhooks, and does not verify inbox delivery. Use it to review HTML form setup, generate an offline QA report, and prepare a browserless test plan before real Formspark testing.

Built by [AdPages from A1 Local](https://a1local.com.au/extensions/) as a free form-endpoint QA resource.

Formspark setup references used by this kit:

- Setup and endpoint shape: https://documentation.formspark.io/setup/
- Spam protection and honeypot guidance: https://documentation.formspark.io/setup/spam-protection.html
- Redirect fields: https://documentation.formspark.io/customization/redirection.html
- HTML validation: https://documentation.formspark.io/html-form/form-validation.html
- AJAX/browserless JSON submissions: https://documentation.formspark.io/examples/ajax.html

## What It Checks

- `action` URL shape: `https://submit-form.com/YOUR_FORM_ID` or the no-credential echo endpoint `https://submit-form.com/echo`.
- Explicit `method="POST"` on the form.
- Named input, select, and textarea controls so submitted values are not silently dropped.
- Required lead fields for agency QA: `email` and `message`.
- Submit control availability without custom JavaScript.
- Honeypot field guidance using `_honeypot` or `_gotcha`, with a warning that honeypots should not be the only production spam control.
- Redirect expectations using `_redirect`, optional `_error`, and `_append=false` to avoid sending submitted values to thank-you page query strings.
- Recommended attribution and qualification field names such as `utm_source`, `utm_medium`, `utm_campaign`, `landing_page_url`, and `referrer_url`.

## Local Commands

```sh
npm --prefix integrations/formspark/adpages-form-endpoint-checker run check
npm --prefix integrations/formspark/adpages-form-endpoint-checker run smoke
```

The local commands read only files in this kit. They do not make network calls and do not need Formspark credentials.

## Copy-Paste No-Credential Test Plan

Use the echo endpoint for a payload-shape test before replacing it with a real form id:

```sh
curl -i 'https://submit-form.com/echo' \
  -X POST \
  -H 'Accept: application/json' \
  -H 'Content-Type: application/json' \
  --data '{"email":"qa@example.com","name":"QA Tester","message":"Formspark echo test","_honeypot":"","utm_source":"local-check"}'
```

For a live form, replace only the endpoint after the form owner approves a test submission:

```sh
curl -i 'https://submit-form.com/YOUR_FORM_ID' \
  -X POST \
  -H 'Accept: application/json' \
  -H 'Content-Type: application/json' \
  --data '{"email":"qa@example.com","name":"QA Tester","message":"Owner-approved live test","_honeypot":"","utm_source":"live-qa"}'
```

Do not use the live version until the Formspark form, notification recipient, spam settings, and client approval are confirmed.

## Intended Use

1. Start from `examples/sample-form.html` or paste a client form into the checker in a future wrapper.
2. Confirm the action URL points to `https://submit-form.com/echo` for no-credential testing or to the copied Formspark form action URL for approved live QA.
3. Confirm every data field has a stable `name` attribute.
4. Confirm `email` and `message` are present and marked `required`.
5. Add `_redirect` for the thank-you page and `_append=false` when lead data should not be appended to the redirect URL.
6. Add `_honeypot` or `_gotcha`, then choose a stronger Formspark spam option such as Botpoison, Turnstile, hCaptcha, reCAPTCHA, Akismet, or custom spam words for production traffic.
7. Run the no-credential echo curl command.
8. After real Formspark testing, confirm the dashboard or notification email receives the expected fields and the thank-you/error redirects behave correctly.

## Non-Destructive QA Rules

- Use fake lead details such as `qa@example.com`; do not paste client PII into fixtures, docs, or screenshots.
- Keep the sample form on `https://submit-form.com/echo` until the form owner approves a live test.
- Redact the live Formspark form id in public QA notes.
- Treat a passing local report as markup readiness only. It is not proof of inbox delivery, dashboard routing, spam filtering, or redirect behavior.
- Record one owner-approved live submission separately with the tested URL, timestamp, expected fields, and redirect result.

## Scope Boundaries

This kit is safe to publish as setup documentation, an agency checklist, or a downloadable resource. It should not be described as a Formspark Marketplace app, official integration, live monitoring service, webhook receiver, deliverability tester, spam-protection product, or CRM sync until those surfaces are actually built and tested.

The current status is intentionally honest: resource kit until real Formspark testing is done.
