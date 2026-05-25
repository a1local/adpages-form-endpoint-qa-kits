const DEFAULT_FIELDS = {
  email: "qa@example.com",
  name: "QA Tester",
  message: "Formspark echo test",
  _honeypot: "",
  utm_source: "local-check",
  landing_page_url: "https://example.com/formspark-check"
};

export function buildFormsparkCurlCommand({
  actionUrl = "https://submit-form.com/echo",
  fields = DEFAULT_FIELDS,
  json = true
} = {}) {
  const endpoint = assertFormsparkEndpoint(actionUrl);
  const payload = JSON.stringify(fields);
  if (json) {
    return [
      `curl -i '${endpoint}' \\`,
      "  -X POST \\",
      "  -H 'Accept: application/json' \\",
      "  -H 'Content-Type: application/json' \\",
      `  --data '${payload}'`
    ].join("\n");
  }

  const formFields = Object.entries(fields)
    .map(([key, value]) => `  --data-urlencode '${key}=${String(value)}'`)
    .join(" \\\n");
  return [
    `curl -i '${endpoint}' \\`,
    "  -X POST \\",
    "  -H 'Accept: application/json' \\",
    formFields
  ].join("\n");
}

export function buildFormsparkFetchInstructions({
  actionUrl = "https://submit-form.com/echo",
  fields = DEFAULT_FIELDS
} = {}) {
  const endpoint = assertFormsparkEndpoint(actionUrl);
  return [
    "Run this only when you intentionally want a browserless POST:",
    "",
    "node --input-type=module <<'NODE'",
    `const response = await fetch(${JSON.stringify(endpoint)}, {`,
    "  method: 'POST',",
    "  headers: {",
    "    Accept: 'application/json',",
    "    'Content-Type': 'application/json'",
    "  },",
    `  body: JSON.stringify(${JSON.stringify(fields, null, 2)})`,
    "});",
    "console.log(response.status, await response.text());",
    "NODE"
  ].join("\n");
}

function assertFormsparkEndpoint(actionUrl) {
  const url = new URL(actionUrl);
  if (url.protocol !== "https:" || url.hostname !== "submit-form.com") {
    throw new Error("Use an HTTPS Formspark endpoint such as https://submit-form.com/echo");
  }
  return url.toString();
}
