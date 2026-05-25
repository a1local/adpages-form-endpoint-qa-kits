import { readFile } from "node:fs/promises";

const PASS = "pass";
const WARN = "warn";
const FAIL = "fail";
const REVIEW = "review";
const NON_DATA_INPUT_TYPES = new Set(["submit", "button", "reset", "image"]);

export async function readTextFile(filePath) {
  return readFile(filePath, "utf8");
}

export async function readJsonFile(filePath) {
  return JSON.parse(await readFile(filePath, "utf8"));
}

export function createEndpointReview({ formHtml, checks, formIndex = 0 }) {
  assert(typeof formHtml === "string" && formHtml.trim(), "formHtml must be a non-empty string");
  const normalized = normalizeChecks(checks);
  const forms = parseForms(formHtml);
  const form = forms[formIndex];

  if (!form) {
    return buildEmptyReport(normalized, forms.length, formIndex);
  }

  const endpoint = validateEndpointUrl(form.attrs.action, normalized.endpoint);
  const controls = form.controls.filter((control) => !isNonDataControl(control));
  const fieldNames = controls.map((control) => control.name).filter(Boolean);
  const missingNames = controls
    .filter((control) => !control.name)
    .map((control) => `${control.tag}${control.type ? `[type=${control.type}]` : ""}`);
  const duplicateNames = findDuplicates(fieldNames);
  const checksList = [
    checkEndpoint(endpoint),
    checkMethod(form, normalized.form.requiredMethod),
    checkFieldNames(fieldNames, normalized.requiredFieldNames),
    checkRequiredFlags(controls, normalized.recommendedRequiredFields),
    checkAllInputsNamed(missingNames),
    checkDuplicateNames(duplicateNames),
    checkSpamProtection(form, controls, normalized.spamProtection),
    checkThankYouExpectation(form, normalized.thankYou),
    checkHandoff(form, fieldNames, normalized.handoff),
    checkFileUploadConfig(form, controls, normalized.form.fileUploadEnctype),
    checkAcceptCharset(form, normalized.form.recommendedAcceptCharset),
    checkTrackingFields(fieldNames, normalized.recommendedFieldNames),
    {
      id: "live_submission",
      status: REVIEW,
      message: "Run one real Basin dashboard test before publishing this as an integration.",
      evidence: "This local checker never submits data or calls Basin."
    }
  ];

  const counts = countStatuses(checksList);
  return {
    kit: normalized.kit,
    version: normalized.kitVersion,
    platform: normalized.platform,
    manualReviewOnly: true,
    doesLiveSubmit: false,
    source: {
      formIndex,
      formsFound: forms.length
    },
    form: {
      id: clean(form.attrs.id),
      action: clean(form.attrs.action),
      method: clean(form.attrs.method || "GET").toUpperCase(),
      enctype: clean(form.attrs.enctype),
      acceptCharset: clean(form.attrs["accept-charset"]),
      dataBasinForm: Object.prototype.hasOwnProperty.call(form.attrs, "data-basin-form"),
      fieldNames,
      controls: controls.map(toPublicControl)
    },
    endpoint,
    checks: checksList,
    score: {
      pass: counts.pass,
      warn: counts.warn,
      fail: counts.fail,
      review: counts.review,
      total: checksList.length,
      readyForLocalReview: counts.fail === 0
    },
    recommendations: buildRecommendations(checksList, normalized),
    handoffNotes: buildHandoffNotes(form, fieldNames, normalized.handoff),
    disclaimers: [
      "Local static review only; no form submission was sent.",
      "Basin account, endpoint ownership, dashboard redirect, spam settings, Zapier keys, and webhook behavior must be verified manually.",
      "Do not publish this as an official Basin app or integration until real account testing and marketplace/legal review are complete."
    ]
  };
}

export function normalizeChecks(checks) {
  assertObject(checks, "checks must be an object");
  assert(checks.kit === "adpages-basin-form-endpoint-checker", "checks.kit mismatch");
  assert(checks.platform === "basin", "checks.platform must be basin");
  assert(checks.manualReviewOnly === true, "checks.manualReviewOnly must be true");
  assert(checks.doesLiveSubmit === false, "checks.doesLiveSubmit must be false");
  assert(checks.requiresApiKey === false, "checks.requiresApiKey must be false");
  assert(checks.requiresWebhookSecret === false, "checks.requiresWebhookSecret must be false");
  assert(checks.writesDataAutomatically === false, "checks.writesDataAutomatically must be false");
  assertObject(checks.endpoint, "checks.endpoint must be an object");
  assert(Array.isArray(checks.endpoint.allowedHosts) && checks.endpoint.allowedHosts.length > 0, "endpoint.allowedHosts must be populated");
  assert(checks.endpoint.requireHttps === true, "endpoint.requireHttps must be true");
  assert(typeof checks.endpoint.pathPattern === "string" && checks.endpoint.pathPattern, "endpoint.pathPattern is required");
  assertObject(checks.form, "checks.form must be an object");
  assert(Array.isArray(checks.requiredFieldNames), "requiredFieldNames must be an array");
  assert(Array.isArray(checks.recommendedFieldNames), "recommendedFieldNames must be an array");
  assertObject(checks.spamProtection, "spamProtection must be an object");
  assertObject(checks.thankYou, "thankYou must be an object");
  assertObject(checks.handoff, "handoff must be an object");

  return {
    kit: clean(checks.kit),
    kitVersion: clean(checks.kitVersion || "0.1.0"),
    platform: clean(checks.platform),
    endpoint: {
      requireHttps: Boolean(checks.endpoint.requireHttps),
      allowedHosts: checks.endpoint.allowedHosts.map((host) => clean(host).toLowerCase()).filter(Boolean),
      pathPattern: clean(checks.endpoint.pathPattern),
      disallowQueryString: Boolean(checks.endpoint.disallowQueryString),
      example: clean(checks.endpoint.example)
    },
    form: {
      requiredMethod: clean(checks.form.requiredMethod || "POST").toUpperCase(),
      recommendedAcceptCharset: clean(checks.form.recommendedAcceptCharset || "UTF-8").toUpperCase(),
      fileUploadEnctype: clean(checks.form.fileUploadEnctype || "multipart/form-data").toLowerCase()
    },
    requiredFieldNames: normalizeNameList(checks.requiredFieldNames),
    recommendedFieldNames: normalizeNameList(checks.recommendedFieldNames),
    recommendedRequiredFields: normalizeNameList(checks.recommendedRequiredFields || []),
    spamProtection: {
      acceptedFormAttributes: normalizeNameList(checks.spamProtection.acceptedFormAttributes || []),
      acceptedControlNames: normalizeNameList(checks.spamProtection.acceptedControlNames || []),
      acceptedProtectionValues: normalizeNameList(checks.spamProtection.acceptedProtectionValues || []),
      guidance: clean(checks.spamProtection.guidance)
    },
    thankYou: {
      localExpectationAttributes: normalizeNameList(checks.thankYou.localExpectationAttributes || []),
      guidance: clean(checks.thankYou.guidance)
    },
    handoff: {
      expectedAttributes: normalizeNameList(checks.handoff.expectedAttributes || []),
      expectedFieldNames: normalizeNameList(checks.handoff.expectedFieldNames || []),
      guidance: clean(checks.handoff.guidance)
    }
  };
}

export function parseForms(html) {
  const forms = [];
  const formPattern = /<form\b([^>]*)>([\s\S]*?)<\/form>/gi;
  let match;

  while ((match = formPattern.exec(html)) !== null) {
    const attrs = parseAttributes(match[1]);
    const body = match[2] || "";
    forms.push({
      attrs,
      controls: parseControls(body)
    });
  }

  return forms;
}

export function parseAttributes(attributeText = "") {
  const attrs = {};
  const attrPattern = /([:\w-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match;

  while ((match = attrPattern.exec(attributeText)) !== null) {
    const key = match[1].toLowerCase();
    const value = match[2] ?? match[3] ?? match[4] ?? true;
    attrs[key] = value === true ? true : clean(value);
  }

  return attrs;
}

export function parseControls(formBody) {
  const controls = [];
  const controlPattern = /<(input|textarea|select)\b([^>]*)>/gi;
  let match;

  while ((match = controlPattern.exec(formBody)) !== null) {
    const tag = match[1].toLowerCase();
    const attrs = parseAttributes(match[2]);
    const type = clean(attrs.type || (tag === "input" ? "text" : tag)).toLowerCase();
    controls.push({
      tag,
      type,
      name: clean(attrs.name),
      required: Object.prototype.hasOwnProperty.call(attrs, "required"),
      hidden: type === "hidden" || attrs.hidden === true,
      attrs
    });
  }

  return controls;
}

export function validateEndpointUrl(action, endpointConfig) {
  const raw = clean(action);
  const issues = [];
  let parsed;

  if (!raw) {
    return {
      url: "",
      isValid: false,
      host: "",
      path: "",
      endpointId: "",
      issues: ["Missing form action URL."]
    };
  }

  try {
    parsed = new URL(raw);
  } catch {
    return {
      url: raw,
      isValid: false,
      host: "",
      path: "",
      endpointId: "",
      issues: ["Form action must be an absolute Basin endpoint URL."]
    };
  }

  if (endpointConfig.requireHttps && parsed.protocol !== "https:") {
    issues.push("Endpoint must use HTTPS.");
  }
  if (!endpointConfig.allowedHosts.includes(parsed.hostname.toLowerCase())) {
    issues.push(`Endpoint host must be ${endpointConfig.allowedHosts.join(" or ")}.`);
  }
  if (!new RegExp(endpointConfig.pathPattern).test(parsed.pathname)) {
    issues.push(`Endpoint path must match ${endpointConfig.example}.`);
  }
  if (endpointConfig.disallowQueryString && parsed.search) {
    issues.push("Endpoint should not include query parameters; send tracking values as named form fields.");
  }
  if (parsed.hash) {
    issues.push("Endpoint should not include a URL hash.");
  }

  const endpointId = parsed.pathname.split("/").filter(Boolean)[1] || "";
  return {
    url: raw,
    isValid: issues.length === 0,
    host: parsed.hostname,
    path: parsed.pathname,
    endpointId,
    issues
  };
}

function buildEmptyReport(normalized, formsFound, formIndex) {
  return {
    kit: normalized.kit,
    version: normalized.kitVersion,
    platform: normalized.platform,
    manualReviewOnly: true,
    doesLiveSubmit: false,
    source: {
      formIndex,
      formsFound
    },
    form: null,
    endpoint: {
      url: "",
      isValid: false,
      host: "",
      path: "",
      endpointId: "",
      issues: ["No form was found at the requested index."]
    },
    checks: [
      {
        id: "form_found",
        status: FAIL,
        message: "No HTML form found to review.",
        evidence: `Requested form index ${formIndex}; found ${formsFound} form(s).`
      }
    ],
    score: {
      pass: 0,
      warn: 0,
      fail: 1,
      review: 0,
      total: 1,
      readyForLocalReview: false
    },
    recommendations: ["Add a form tag before running this checker."],
    handoffNotes: [],
    disclaimers: [
      "Local static review only; no form submission was sent."
    ]
  };
}

function checkEndpoint(endpoint) {
  return {
    id: "basin_endpoint_url",
    status: endpoint.isValid ? PASS : FAIL,
    message: endpoint.isValid ? "Form action uses a Basin endpoint URL." : "Form action does not match the expected Basin endpoint URL shape.",
    evidence: endpoint.isValid ? `${endpoint.host}${endpoint.path}` : endpoint.issues.join(" ")
  };
}

function checkMethod(form, requiredMethod) {
  const method = clean(form.attrs.method || "GET").toUpperCase();
  return {
    id: "form_method",
    status: method === requiredMethod ? PASS : FAIL,
    message: method === requiredMethod ? "Form method is POST." : "Form method should be POST for Basin submissions.",
    evidence: `method=${method || "missing"}`
  };
}

function checkFieldNames(fieldNames, requiredFieldNames) {
  const fieldSet = new Set(fieldNames.map(normalizeName));
  const missing = requiredFieldNames.filter((fieldName) => !fieldSet.has(fieldName));
  return {
    id: "required_field_names",
    status: missing.length === 0 ? PASS : FAIL,
    message: missing.length === 0 ? "Required field names are present." : "Required field names are missing.",
    evidence: missing.length === 0 ? requiredFieldNames.join(", ") : `missing: ${missing.join(", ")}`
  };
}

function checkRequiredFlags(controls, recommendedRequiredFields) {
  const byName = new Map(controls.map((control) => [normalizeName(control.name), control]));
  const missingRequiredFlag = recommendedRequiredFields
    .map((fieldName) => byName.get(fieldName))
    .filter((control) => control && !control.required)
    .map((control) => control.name);

  return {
    id: "required_flags",
    status: missingRequiredFlag.length === 0 ? PASS : WARN,
    message: missingRequiredFlag.length === 0 ? "Core conversion fields are marked required." : "Some core conversion fields are present but not marked required.",
    evidence: missingRequiredFlag.length === 0 ? recommendedRequiredFields.join(", ") : `not required: ${missingRequiredFlag.join(", ")}`
  };
}

function checkAllInputsNamed(missingNames) {
  return {
    id: "all_controls_named",
    status: missingNames.length === 0 ? PASS : FAIL,
    message: missingNames.length === 0 ? "All data controls have name attributes." : "Every submitted control needs a name attribute.",
    evidence: missingNames.length === 0 ? "All controls are named." : `missing names: ${missingNames.join(", ")}`
  };
}

function checkDuplicateNames(duplicateNames) {
  return {
    id: "duplicate_field_names",
    status: duplicateNames.length === 0 ? PASS : WARN,
    message: duplicateNames.length === 0 ? "No duplicate field names found." : "Duplicate field names need manual review.",
    evidence: duplicateNames.length === 0 ? "No duplicates." : duplicateNames.join(", ")
  };
}

function checkSpamProtection(form, controls, spamProtection) {
  const formValue = clean(form.attrs["data-basin-spam-protection"]).toLowerCase();
  const hasFormProtection = spamProtection.acceptedProtectionValues.includes(formValue);
  const controlNames = new Set(controls.map((control) => normalizeName(control.name)));
  const hasControlProtection = spamProtection.acceptedControlNames.some((name) => controlNames.has(name));
  return {
    id: "spam_protection",
    status: hasFormProtection || hasControlProtection ? PASS : WARN,
    message: hasFormProtection || hasControlProtection ? "Spam protection signal is present." : "Add Basin spam protection or a honeypot before sending traffic.",
    evidence: hasFormProtection ? `data-basin-spam-protection=${formValue}` : hasControlProtection ? "honeypot/CAPTCHA field present" : spamProtection.guidance
  };
}

function checkThankYouExpectation(form, thankYou) {
  const present = thankYou.localExpectationAttributes.filter((attr) => Boolean(form.attrs[attr]));
  return {
    id: "thank_you_expectation",
    status: present.length > 0 ? PASS : WARN,
    message: present.length > 0 ? "Thank-you or success behavior is documented in the form markup." : "Document the expected success/thank-you behavior for QA.",
    evidence: present.length > 0 ? present.map((attr) => `${attr}=${form.attrs[attr]}`).join("; ") : thankYou.guidance
  };
}

function checkHandoff(form, fieldNames, handoff) {
  const attrs = handoff.expectedAttributes.filter((attr) => Boolean(form.attrs[attr]));
  const fieldSet = new Set(fieldNames.map(normalizeName));
  const fields = handoff.expectedFieldNames.filter((fieldName) => fieldSet.has(fieldName));
  return {
    id: "handoff_notes",
    status: attrs.length > 0 || fields.length > 0 ? PASS : WARN,
    message: attrs.length > 0 || fields.length > 0 ? "Zapier/webhook/CRM handoff context is documented." : "Document the post-Basin handoff path.",
    evidence: attrs.length > 0 || fields.length > 0 ? [...attrs, ...fields].join(", ") : handoff.guidance
  };
}

function checkFileUploadConfig(form, controls, requiredEnctype) {
  const hasFile = controls.some((control) => control.type === "file");
  const enctype = clean(form.attrs.enctype).toLowerCase();
  return {
    id: "file_upload_encoding",
    status: !hasFile || enctype === requiredEnctype ? PASS : WARN,
    message: !hasFile ? "No file inputs found." : enctype === requiredEnctype ? "File upload encoding is set." : "File inputs should use multipart/form-data.",
    evidence: !hasFile ? "No file inputs." : `enctype=${enctype || "missing"}`
  };
}

function checkAcceptCharset(form, expectedCharset) {
  const charset = clean(form.attrs["accept-charset"]).toUpperCase();
  return {
    id: "accept_charset",
    status: charset === expectedCharset ? PASS : WARN,
    message: charset === expectedCharset ? "Form accept-charset is UTF-8." : "Add accept-charset=\"UTF-8\" for cleaner submission handling.",
    evidence: `accept-charset=${charset || "missing"}`
  };
}

function checkTrackingFields(fieldNames, recommendedFieldNames) {
  const fieldSet = new Set(fieldNames.map(normalizeName));
  const missing = recommendedFieldNames.filter((fieldName) => !fieldSet.has(fieldName));
  return {
    id: "tracking_and_handoff_fields",
    status: missing.length === 0 ? PASS : WARN,
    message: missing.length === 0 ? "Recommended tracking and handoff fields are present." : "Some recommended tracking or handoff fields are missing.",
    evidence: missing.length === 0 ? recommendedFieldNames.join(", ") : `missing: ${missing.join(", ")}`
  };
}

function countStatuses(checksList) {
  return checksList.reduce((counts, item) => {
    counts[item.status] = (counts[item.status] || 0) + 1;
    return counts;
  }, { pass: 0, warn: 0, fail: 0, review: 0 });
}

function buildRecommendations(checksList, normalized) {
  const recommendations = checksList
    .filter((item) => item.status === FAIL || item.status === WARN)
    .map((item) => item.message);
  recommendations.push(normalized.spamProtection.guidance);
  recommendations.push(normalized.thankYou.guidance);
  recommendations.push(normalized.handoff.guidance);
  return [...new Set(recommendations)];
}

function buildHandoffNotes(form, fieldNames, handoff) {
  const notes = [];
  for (const attr of handoff.expectedAttributes) {
    if (form.attrs[attr]) {
      notes.push(`${attr}: ${form.attrs[attr]}`);
    }
  }
  const fieldSet = new Set(fieldNames.map(normalizeName));
  for (const fieldName of handoff.expectedFieldNames) {
    if (fieldSet.has(fieldName)) {
      notes.push(`field:${fieldName}`);
    }
  }
  return notes;
}

function toPublicControl(control) {
  return {
    tag: control.tag,
    type: control.type,
    name: control.name,
    required: control.required,
    hidden: control.hidden
  };
}

function findDuplicates(values) {
  const seen = new Set();
  const duplicates = new Set();
  for (const value of values.map(normalizeName).filter(Boolean)) {
    if (seen.has(value)) {
      duplicates.add(value);
    }
    seen.add(value);
  }
  return [...duplicates];
}

function isNonDataControl(control) {
  return control.tag === "input" && NON_DATA_INPUT_TYPES.has(control.type);
}

function normalizeNameList(values) {
  assert(Array.isArray(values), "name list must be an array");
  return values.map(normalizeName).filter(Boolean);
}

function normalizeName(value) {
  return clean(value).toLowerCase();
}

function clean(value) {
  return value === undefined || value === null ? "" : String(value).trim();
}

function assertObject(value, message) {
  assert(value && typeof value === "object" && !Array.isArray(value), message);
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}
