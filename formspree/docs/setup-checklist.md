# Formspree Form Endpoint Setup Checklist

Use this checklist before sending paid, local SEO, or client campaign traffic to a Formspree form.

## Static Markup Checks

- Use the Formspree dashboard endpoint in the form action: `https://formspree.io/f/{form_id}`.
- Use `method="POST"`.
- Give every captured input, textarea, and select a `name` attribute.
- Include an email input named `email` for Reply-To behavior.
- Use `type="email"` and `required` on the email field.
- Include a `message` field for the main lead/request text.
- Include `name` and `phone` when the client expects direct follow-up.
- Add a hidden or controlled `subject` field so notification emails are easy to recognize.
- Add hidden `utm_source`, `utm_medium`, `utm_campaign`, `landing_page_url`, and `referrer_url` fields when campaign attribution matters.
- Add a hidden `_gotcha` honeypot field, keep it empty, and never mark it required.

## Dashboard Checks

- Confirm the target email recipients and notification routing in Formspree.
- Confirm the thank-you redirect in Formspree settings or rules. Static markup can document the expected thank-you URL, but cannot prove the dashboard setting.
- Confirm the Restrict to Domain setting for the production domain.
- Confirm spam settings, reCAPTCHA or other anti-abuse settings, and any custom rules.
- Confirm integrations such as Slack, HubSpot, Mailchimp, or CRM plugins use the expected field names.

## Safe Test Steps

1. Run `npm --prefix integrations/formspree/adpages-form-endpoint-checker run check` and fix any failing static markup checks.
2. Use a clearly labelled test lead and an approved test email address.
3. Submit once from the final production or staging page.
4. Verify Formspree dashboard capture, email delivery, Reply-To behavior, thank-you redirect, spam status, and any downstream integration.
5. Save the timestamp, tested URL, expected thank-you URL, and screenshot in the client QA record.

Keep the QA record non-sensitive: use fake lead details, redact the form id in shared materials, and store screenshots only where the client expects launch evidence to live.

## What This Kit Does Not Prove

- It does not prove the endpoint exists in a real Formspree account.
- It does not prove the dashboard redirect is configured.
- It does not prove email delivery or Reply-To behavior in a real inbox.
- It does not prove spam filters, rules, or domain restriction settings are active.
- It does not submit forms or call Formspree APIs.
