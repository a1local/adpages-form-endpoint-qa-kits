# Basin Form Endpoint Checker Setup Checklist

Use this checklist before sending paid traffic, SEO pages, or client launch forms to Basin.

## 1. Copy The Basin Endpoint

- Create or open the correct form in Basin.
- Copy the endpoint from the Basin setup page.
- Confirm the HTML uses `action="https://usebasin.com/f/YOUR_FORM_ID"`.
- Confirm the HTML uses `method="POST"`.
- Keep attribution values in named fields, not on the Basin endpoint query string.

## 2. Confirm Submitted Field Names

- Every submitted `input`, `select`, and `textarea` needs a `name` attribute.
- Keep the main contact fields simple: `name`, `email`, `phone`, `service`, and `message`.
- Mark conversion-critical fields such as `email` and `message` as `required`.
- Add hidden tracking fields when the form is used for campaigns: `landing_page_url`, `referrer_url`, `utm_source`, `utm_medium`, `utm_campaign`, `utm_term`, `utm_content`, `gclid`, `msclkid`, and `fbclid`.

## 3. Add Spam Protection Notes

- Configure spam filtering in the Basin dashboard before publishing.
- If using BasinJS/CAPTCHA, document the selected option with `data-basin-spam-protection`.
- If using a honeypot, keep the field hidden from users and make sure the handoff team knows what it is.
- Do not rely on this static checker as proof that live spam filtering is active.

## 4. Document Success And Redirect Behavior

- Record the expected thank-you page or success state with `data-thank-you-url`, `data-success-target`, or implementation notes.
- Manually test the actual Basin redirect/success behavior because custom redirects may be configured in the Basin dashboard and may be plan dependent.
- Confirm analytics events fire after successful submission if the client needs conversion tracking.

## 5. Document Zapier, Webhook, Or CRM Handoff

- Decide where submissions go after Basin: email notification, Zapier, webhook, Google Sheets, Slack, CRM, or manual inbox triage.
- Record the owner with a visible implementation note such as `data-zapier-handoff`, `data-webhook-owner`, `data-crm-handoff`, or a hidden `workflow_handoff` field.
- For Zapier, confirm the correct Basin form-specific Zapier key is used inside Zapier, not in client-side code.
- For webhooks, confirm retry expectations, payload format, signing-secret handling, and failure alerts with the implementation owner.

## 6. Run Local Review

```sh
npm --prefix integrations/basin/adpages-form-endpoint-checker run check
npm --prefix integrations/basin/adpages-form-endpoint-checker run smoke
```

## 7. Do One Real Basin Test Before Launch

- Submit one controlled test lead through the final production page.
- Confirm the submission appears in the Basin dashboard.
- Confirm notification email, Zapier, webhook, spreadsheet, CRM, and thank-you behavior.
- Delete or label the test lead according to the client's data policy.
- Keep shared QA evidence non-sensitive: use fake lead details, redact endpoint ids and webhook destinations, and store screenshots only where the client expects launch evidence to live.
