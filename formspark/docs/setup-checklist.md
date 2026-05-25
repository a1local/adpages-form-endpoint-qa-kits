# Formspark Setup Checklist

Use this checklist before pointing a client landing page form at live traffic.

## 1. Confirm the Action URL

- No-credential testing: `https://submit-form.com/echo`
- Live testing after approval: `https://submit-form.com/YOUR_FORM_ID`
- Use HTTPS.
- Use the `submit-form.com` host.
- Keep one path segment only.
- Avoid query strings and hash fragments in the form `action`.

## 2. Confirm the Form Method

Use an explicit POST method:

```html
<form method="POST" action="https://submit-form.com/echo">
```

## 3. Confirm Field Names

Every input, select, and textarea that should be sent must have a `name` attribute.

Minimum agency QA fields:

- `email`, preferably `<input type="email" name="email" required>`
- `message`, preferably `<textarea name="message" required></textarea>`

Recommended lead and attribution fields:

- `name`
- `phone`
- `company`
- `service`
- `utm_source`
- `utm_medium`
- `utm_campaign`
- `landing_page_url`
- `referrer_url`

## 4. Confirm Spam Guidance

Add a simple Formspark honeypot:

```html
<input type="checkbox" name="_honeypot" style="display:none" tabindex="-1" autocomplete="off">
```

Do not treat a honeypot as complete production spam protection. Pick and test a stronger Formspark spam option for real traffic.

## 5. Confirm Redirect Expectations

Custom thank-you page:

```html
<input type="hidden" name="_redirect" value="https://example.com/thanks">
```

Avoid appending submitted entries to the thank-you URL:

```html
<input type="hidden" name="_append" value="false">
```

Optional error destination:

```html
<input type="hidden" name="_error" value="https://example.com/form-error">
```

## 6. Run the Local Checks

```sh
npm --prefix integrations/formspark/adpages-form-endpoint-checker run check
npm --prefix integrations/formspark/adpages-form-endpoint-checker run smoke
```

## 7. Run a Browserless Echo Test

This does not require live credentials:

```sh
curl -i 'https://submit-form.com/echo' \
  -X POST \
  -H 'Accept: application/json' \
  -H 'Content-Type: application/json' \
  --data '{"email":"qa@example.com","name":"QA Tester","message":"Formspark echo test","_honeypot":"","utm_source":"local-check"}'
```

## 8. Run Owner-Approved Live QA

Only after approval, replace `/echo` with the copied Formspark action URL and submit one test lead.

Confirm:

- The Formspark dashboard or notification email receives the expected fields.
- Required browser validation blocks empty email and message values.
- Honeypot submissions are ignored.
- The thank-you page opens.
- Submitted values are not appended to the thank-you URL when `_append=false` is present.
- Error handling is clear if Formspark rejects the submission.

## 9. Record the Result

Keep a short QA note with:

- Client or site name.
- Form URL.
- Formspark action URL with the form id redacted if sharing publicly.
- Tested fields.
- Redirect result.
- Spam setting selected.
- Known follow-up items.

Keep the note non-sensitive: use fake lead details, redact the form id in shared docs, and store screenshots only where the client expects QA evidence to live.
