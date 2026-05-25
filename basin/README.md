# AdPages Basin Form Endpoint Checker

Local-only resource kit for agencies reviewing static lead forms before pointing traffic at a Basin form endpoint.

This kit does not submit test leads, does not call the Basin API, does not process webhooks, does not require Basin API keys, and does not store respondent data. It reviews local HTML and produces a deterministic report covering endpoint URL shape, form method, field names, spam-protection signals, thank-you expectations, and Zapier/webhook handoff notes.

Built by [AdPages from A1 Local](https://a1local.com.au/extensions/) as a free form-endpoint QA resource.

## What It Produces

- A Basin endpoint URL check for `https://usebasin.com/f/{form_id}` style actions.
- A form method/action review that expects `method="POST"` and an HTTPS Basin endpoint.
- Required and recommended field-name checks for agency lead forms.
- Spam/honeypot guidance covering Basin dashboard settings, BasinJS/CAPTCHA markers, and a local honeypot signal.
- Thank-you/redirect documentation checks without claiming dashboard access.
- Zapier, webhook, CRM, and inbox handoff notes so client teams know where submissions should go after Basin receives them.
- A `snippets/basin-hidden-fields.js` helper that adds UTM, click ID, landing-page, and referrer hidden fields to a form in the browser before submission.

## Local Commands

```sh
npm --prefix integrations/basin/adpages-form-endpoint-checker run check
npm --prefix integrations/basin/adpages-form-endpoint-checker run smoke
```

## Basin Setup Notes

Basin's own docs show HTML forms using a unique endpoint in the form action and `method="POST"`. This checker treats `https://usebasin.com/f/1a2b3c4d5e6f` as the expected public endpoint shape for local review.

Before publishing a client form, manually confirm:

- The form action matches the Basin endpoint copied from the correct Basin dashboard form.
- The form method is `POST`.
- Every submitted input, select, or textarea has a `name` attribute.
- Contact fields such as `name`, `email`, and `message` exist, and conversion-critical fields are marked `required`.
- UTM/click ID fields are passed as hidden inputs instead of query parameters on the Basin endpoint.
- Spam protection is configured in Basin and represented in implementation notes.
- Redirect or success handling is tested against the real Basin form. Custom redirects may be dashboard/plan dependent.
- Zapier, webhook, Google Sheets, CRM, Slack, or inbox routing is documented and tested with a real submission.

## Non-Destructive QA Rules

- Use fake lead details such as `qa@example.com`; do not paste real enquiries or client PII into fixtures.
- Keep the sample Basin endpoint as a fixture until the Basin form owner approves one live submission.
- Redact the Basin form id, Zapier keys, webhook URLs, and recipient addresses in public notes.
- Treat a passing local report as markup and handoff documentation readiness only. Dashboard ownership, spam settings, routing, webhook delivery, and redirect behavior still need live confirmation.
- Record the approved live test separately with the tested page URL, timestamp, expected fields, dashboard result, downstream handoff result, and redirect result.

## Intended Publishing Position

Publish this as a free Basin form QA checklist, static form endpoint checker, implementation template, or agency handoff resource. It is not an official Basin app, not a Basin marketplace listing, not a webhook processor, and not a live endpoint monitor until real account testing, security review, support docs, and Basin-specific listing requirements are complete.

## Files

- `config/checks.json` defines the endpoint, field, spam, redirect, and handoff checks.
- `examples/sample-form.html` is the local HTML fixture.
- `examples/sample-result.json` is the expected static review report.
- `src/form-endpoint-checker.mjs` parses local form markup and builds the report.
- `snippets/basin-hidden-fields.js` adds attribution hidden fields in browser contexts.
- `docs/setup-checklist.md` lists manual Basin setup and QA steps.
- `PUBLISH_BLOCKERS.md` documents what must happen before any app/integration claim.

## Reference Docs Checked

- Basin form backend endpoint and `POST` form setup: https://docs.usebasin.com/creating-forms/form-backend/
- Basin quickstart endpoint shape: https://docs.usebasin.com/getting-started/quickstart/
- Basin spam protection overview: https://docs.usebasin.com/spam-protection/overview/
- Basin Zapier integration notes: https://docs.usebasin.com/integrations/zapier/
- Basin webhooks notes: https://docs.usebasin.com/integrations/webhooks/
