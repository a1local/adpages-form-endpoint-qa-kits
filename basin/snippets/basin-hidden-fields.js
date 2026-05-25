const DEFAULT_FIELD_NAMES = [
  "landing_page_url",
  "referrer_url",
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "gclid",
  "msclkid",
  "fbclid"
];

export function collectBasinHiddenFieldValues({ locationHref, referrer = "", search = "" } = {}) {
  const href = locationHref || (typeof window !== "undefined" ? window.location.href : "");
  const query = search || safeUrl(href)?.search || "";
  const params = new URLSearchParams(query);
  const values = {
    landing_page_url: href,
    referrer_url: referrer || (typeof document !== "undefined" ? document.referrer : "")
  };

  for (const key of DEFAULT_FIELD_NAMES.slice(2)) {
    const value = params.get(key);
    if (value) {
      values[key] = value;
    }
  }

  return values;
}

export function upsertBasinHiddenFields(form, values = collectBasinHiddenFieldValues()) {
  if (!form || typeof form.querySelector !== "function" || typeof form.appendChild !== "function") {
    throw new Error("upsertBasinHiddenFields requires a form element");
  }

  const doc = form.ownerDocument || document;
  for (const [name, value] of Object.entries(values)) {
    if (!name || value === undefined || value === null || value === "") {
      continue;
    }
    let input = form.querySelector(`input[type="hidden"][name="${cssEscape(name)}"]`);
    if (!input) {
      input = doc.createElement("input");
      input.type = "hidden";
      input.name = name;
      form.appendChild(input);
    }
    input.value = String(value);
  }
}

export function attachBasinHiddenFields(selector = "form[data-basin-form]") {
  if (typeof document === "undefined") {
    return [];
  }
  const forms = [...document.querySelectorAll(selector)];
  for (const form of forms) {
    upsertBasinHiddenFields(form);
  }
  return forms;
}

function safeUrl(value) {
  try {
    return value ? new URL(value) : null;
  } catch {
    return null;
  }
}

function cssEscape(value) {
  if (typeof CSS !== "undefined" && typeof CSS.escape === "function") {
    return CSS.escape(value);
  }
  return String(value).replace(/["\\]/g, "\\$&");
}
