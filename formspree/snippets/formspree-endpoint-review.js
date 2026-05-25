export function collectFormspreeEndpointHints(root = globalThis.document) {
  if (!root || typeof root.querySelectorAll !== "function") {
    return [];
  }

  return Array.from(root.querySelectorAll("form")).map((form, index) => summarizeForm(form, index));
}

export function summarizeForm(form, index = 0) {
  const action = form.getAttribute("action") || "";
  const method = (form.getAttribute("method") || "GET").toUpperCase();
  const fields = Array.from(form.querySelectorAll("input, textarea, select"))
    .map((field) => field.getAttribute("name"))
    .filter(Boolean);
  const lowerFields = fields.map((field) => field.toLowerCase());

  return {
    index,
    name: form.getAttribute("name") || form.getAttribute("id") || `form-${index + 1}`,
    action,
    method,
    looksLikeFormspree: /^https:\/\/formspree\.io\/f\/[A-Za-z0-9_-]+\/?$/.test(action),
    hasEmailReplyTo: lowerFields.includes("email"),
    hasMessage: lowerFields.includes("message") || lowerFields.includes("msg"),
    hasHoneypot: lowerFields.includes("_gotcha"),
    fieldNames: fields
  };
}
