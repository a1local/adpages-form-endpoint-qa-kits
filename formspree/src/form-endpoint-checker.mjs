import { readFile } from "node:fs/promises";

const DEFAULT_BASE_URL = "https://example.com/contact/";
const IGNORED_UNNAMED_INPUT_TYPES = new Set(["submit", "button", "reset", "image"]);

export async function readTextFile(filePath) {
  return readFile(filePath, "utf8");
}

export async function readJsonFile(filePath) {
  return JSON.parse(await readFile(filePath, "utf8"));
}

export function createEndpointReport({ html, config, sourcePath = "inline-html" }) {
  assert(typeof html === "string", "html must be a string");
  const normalized = normalizeConfig(config);
  const forms = extractForms(html).map((form, index) => analyzeForm(form, index, normalized));
  const allChecks = forms.flatMap((form) => form.checks);
  const summary = summarizeChecks(allChecks, normalized.scoring);

  return {
    kit: normalized.kit,
    version: normalized.kitVersion,
    platform: normalized.platform,
    manualReviewOnly: true,
    disclaimer: "Static local review only. This kit does not submit forms, call Formspree APIs, verify dashboard settings, or confirm email delivery.",
    source: {
      path: sourcePath,
      formsAnalyzed: forms.length
    },
    summary,
    forms,
    globalChecks: buildGlobalChecks(forms),
    recommendedNextSteps: buildNextSteps(summary),
    publishPosition: "Free Formspree setup checklist and local QA fixture. Do not describe it as an official Formspree app, API integration, or live endpoint tester until real-account testing is added."
  };
}

export function normalizeConfig(config) {
  assertObject(config, "config must be an object");
  assert(config.kit === "adpages-formspree-form-endpoint-checker", "config.kit mismatch");
  assert(config.platform === "formspree", "config.platform must be formspree");
  assert(config.manualReviewOnly === true, "config.manualReviewOnly must be true");
  assert(config.requiresFormspreeApi === false, "config must avoid Formspree API requirements");
  assert(config.performsLiveSubmission === false, "config must avoid live submissions");
  assert(config.requiresOAuth === false, "config must avoid OAuth requirements");
  assert(config.requiresSecrets === false, "config must avoid secret requirements");
  assert(config.writesDataAutomatically === false, "config must disclose no automatic writes");
  assertObject(config.endpoint, "config.endpoint is required");
  assertObject(config.fields, "config.fields is required");

  const scoring = {
    failPenalty: numberOr(config.scoring?.failPenalty, 18),
    reviewPenalty: numberOr(config.scoring?.reviewPenalty, 5),
    passThreshold: numberOr(config.scoring?.passThreshold, 90),
    reviewThreshold: numberOr(config.scoring?.reviewThreshold, 75)
  };

  return {
    kit: clean(config.kit),
    kitVersion: clean(config.kitVersion || "0.1.0"),
    platform: clean(config.platform),
    endpoint: {
      allowedHosts: new Set((config.endpoint.allowedHosts || ["formspree.io"]).map((host) => clean(host).toLowerCase())),
      preferredActionPattern: new RegExp(config.endpoint.preferredActionPattern || "^/f/[A-Za-z0-9_-]+/?$"),
      legacyEmailPathPattern: new RegExp(config.endpoint.legacyEmailPathPattern || "^/[^/]+@[^/]+$"),
      requiresHttps: config.endpoint.requiresHttps !== false,
      requiredMethod: clean(config.endpoint.requiredMethod || "post").toLowerCase()
    },
    fields: {
      replyToPreferred: clean(config.fields.replyToPreferred || "email"),
      replyToLegacyFallback: clean(config.fields.replyToLegacyFallback || "_replyto"),
      requiredForLaunch: stringArray(config.fields.requiredForLaunch),
      recommendedContactFields: stringArray(config.fields.recommendedContactFields),
      recommendedHiddenFields: stringArray(config.fields.recommendedHiddenFields),
      honeypotName: clean(config.fields.honeypotName || "_gotcha")
    },
    reviewAttributes: {
      thankYouUrl: clean(config.reviewAttributes?.thankYouUrl || "data-expected-thank-you"),
      dashboardRedirectReviewed: clean(config.reviewAttributes?.dashboardRedirectReviewed || "data-dashboard-redirect-reviewed"),
      restrictDomainReviewed: clean(config.reviewAttributes?.restrictDomainReviewed || "data-restrict-domain-reviewed")
    },
    scoring
  };
}

export function extractForms(html) {
  const forms = [];
  const pattern = /<form\b([^>]*)>([\s\S]*?)<\/form>/gi;
  let match;

  while ((match = pattern.exec(html)) !== null) {
    const attributes = parseAttributes(match[1]);
    forms.push({
      attributes,
      html: match[0],
      body: match[2],
      controls: extractControls(match[2])
    });
  }

  return forms;
}

function analyzeForm(form, index, config) {
  const formName = clean(form.attributes.name || form.attributes.id || `form-${index + 1}`);
  const action = clean(form.attributes.action);
  const method = clean(form.attributes.method || "get").toLowerCase();
  const endpoint = inspectEndpoint(action, config);
  const controls = form.controls.map((control) => summarizeControl(control));
  const namedControls = controls.filter((control) => control.name);
  const fieldNames = namedControls.map((control) => control.name);
  const lowerFieldNames = new Set(fieldNames.map((name) => name.toLowerCase()));
  const checkContext = { form, config, endpoint, controls, namedControls, fieldNames, lowerFieldNames, method };
  const checks = [
    checkEndpointShape(checkContext),
    checkMethod(checkContext),
    checkNamedControls(checkContext),
    checkRequiredLaunchFields(checkContext),
    checkReplyToGuidance(checkContext),
    checkContactContext(checkContext),
    checkSubjectGuidance(checkContext),
    checkHoneypot(checkContext),
    checkAttributionFields(checkContext),
    checkThankYouExpectation(checkContext),
    checkDomainRestriction(checkContext),
    checkLiveSubmissionScope()
  ];
  const summary = summarizeChecks(checks, config.scoring);

  return {
    index,
    name: formName,
    action,
    method,
    endpoint,
    fields: {
      totalControls: controls.length,
      namedControls: namedControls.length,
      names: fieldNames
    },
    summary,
    checks
  };
}

function inspectEndpoint(action, config) {
  if (!action) {
    return {
      status: "fail",
      kind: "missing",
      host: "",
      path: "",
      normalizedUrl: "",
      message: "Form action is missing."
    };
  }

  let url;
  try {
    url = new URL(action, DEFAULT_BASE_URL);
  } catch {
    return {
      status: "fail",
      kind: "invalid-url",
      host: "",
      path: "",
      normalizedUrl: action,
      message: "Form action is not a valid URL."
    };
  }

  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  const path = url.pathname;
  const normalizedUrl = url.toString();

  if (!config.endpoint.allowedHosts.has(host)) {
    return {
      status: "fail",
      kind: "not-formspree",
      host,
      path,
      normalizedUrl,
      message: "Action does not point to a Formspree host."
    };
  }

  if (config.endpoint.requiresHttps && url.protocol !== "https:") {
    return {
      status: "fail",
      kind: "insecure-formspree-url",
      host,
      path,
      normalizedUrl,
      message: "Formspree action should use HTTPS."
    };
  }

  if (config.endpoint.preferredActionPattern.test(path)) {
    return {
      status: "pass",
      kind: "modern-formspree-endpoint",
      host,
      path,
      normalizedUrl,
      message: "Action matches the current Formspree /f/{form_id} endpoint shape."
    };
  }

  if (config.endpoint.legacyEmailPathPattern.test(path)) {
    return {
      status: "review",
      kind: "legacy-email-endpoint",
      host,
      path,
      normalizedUrl,
      message: "Action looks like a legacy email-based Formspree endpoint. Replace it with the dashboard endpoint."
    };
  }

  return {
    status: "review",
    kind: "unrecognized-formspree-path",
    host,
    path,
    normalizedUrl,
    message: "Action is on Formspree but does not match the preferred /f/{form_id} shape."
  };
}

function checkEndpointShape({ endpoint }) {
  return makeCheck({
    id: "endpoint-url-shape",
    title: "Endpoint URL shape",
    status: endpoint.status,
    severity: endpoint.status === "pass" ? "low" : endpoint.status === "fail" ? "critical" : "medium",
    evidence: endpoint.normalizedUrl || "No action URL",
    recommendation: endpoint.status === "pass"
      ? "Keep the dashboard-provided Formspree endpoint in the form action."
      : endpoint.message
  });
}

function checkMethod({ method, config }) {
  const expected = config.endpoint.requiredMethod;
  const status = method === expected ? "pass" : "fail";
  return makeCheck({
    id: "method-post",
    title: "POST method",
    status,
    severity: status === "pass" ? "low" : "critical",
    evidence: `method=${method}`,
    recommendation: status === "pass"
      ? "Form method is POST."
      : "Set the form method to POST before sending traffic."
  });
}

function checkNamedControls({ controls, namedControls }) {
  const unnamed = controls.filter((control) => {
    if (control.name) return false;
    if (control.tag === "button") return false;
    if (control.tag === "input" && IGNORED_UNNAMED_INPUT_TYPES.has(control.type)) return false;
    return true;
  });

  return makeCheck({
    id: "named-fields",
    title: "Field name attributes",
    status: unnamed.length === 0 && namedControls.length > 0 ? "pass" : "fail",
    severity: unnamed.length === 0 ? "low" : "high",
    evidence: `${namedControls.length} named controls, ${unnamed.length} unnamed data controls`,
    recommendation: unnamed.length === 0
      ? "All data fields have names that Formspree can save."
      : "Add name attributes to every input, textarea, and select that should be captured."
  });
}

function checkRequiredLaunchFields({ lowerFieldNames, config }) {
  const missing = config.fields.requiredForLaunch.filter((field) => !lowerFieldNames.has(field.toLowerCase()));
  return makeCheck({
    id: "required-field-names",
    title: "Required launch field names",
    status: missing.length === 0 ? "pass" : "fail",
    severity: missing.length === 0 ? "low" : "high",
    evidence: missing.length === 0
      ? config.fields.requiredForLaunch.join(", ")
      : `Missing: ${missing.join(", ")}`,
    recommendation: missing.length === 0
      ? "Core Formspree field names are present."
      : "Add the missing field names so notifications and downstream plugins have usable lead data."
  });
}

function checkReplyToGuidance({ namedControls, lowerFieldNames, config }) {
  const preferred = config.fields.replyToPreferred;
  const legacy = config.fields.replyToLegacyFallback;
  const preferredField = findControlByName(namedControls, preferred);
  const legacyField = findControlByName(namedControls, legacy);

  if (preferredField) {
    const typeOk = preferredField.type === "email";
    const requiredOk = preferredField.required;
    return makeCheck({
      id: "reply-to-email",
      title: "Reply-To email guidance",
      status: typeOk && requiredOk ? "pass" : "review",
      severity: typeOk ? "low" : "medium",
      evidence: `name=${preferred}; type=${preferredField.type || "not set"}; required=${requiredOk}`,
      recommendation: typeOk && requiredOk
        ? "The email field is ready to drive Formspree Reply-To behavior."
        : "Use name=\"email\", type=\"email\", and required for reliable reply handling."
    });
  }

  if (legacyField || lowerFieldNames.has(legacy.toLowerCase())) {
    return makeCheck({
      id: "reply-to-email",
      title: "Reply-To email guidance",
      status: "review",
      severity: "medium",
      evidence: `Found ${legacy} without preferred ${preferred}`,
      recommendation: "Prefer name=\"email\" for current Formspree Reply-To behavior; keep legacy fallback only after account testing."
    });
  }

  return makeCheck({
    id: "reply-to-email",
    title: "Reply-To email guidance",
    status: "fail",
    severity: "high",
    evidence: "No email or legacy reply-to field found",
    recommendation: "Add an email field named email so reply handling and integrations receive the submitter address."
  });
}

function checkContactContext({ lowerFieldNames, config }) {
  const present = config.fields.recommendedContactFields.filter((field) => lowerFieldNames.has(field.toLowerCase()));
  const missing = config.fields.recommendedContactFields.filter((field) => !lowerFieldNames.has(field.toLowerCase()));
  return makeCheck({
    id: "contact-context",
    title: "Contact context fields",
    status: missing.length === 0 ? "pass" : "review",
    severity: "medium",
    evidence: `Present: ${present.join(", ") || "none"}; missing: ${missing.join(", ") || "none"}`,
    recommendation: missing.length === 0
      ? "Name and phone context are available for lead qualification."
      : "Add missing contact fields if the agency needs phone follow-up or CRM enrichment."
  });
}

function checkSubjectGuidance({ lowerFieldNames }) {
  const hasSubject = lowerFieldNames.has("subject");
  return makeCheck({
    id: "subject-guidance",
    title: "Notification subject guidance",
    status: hasSubject ? "pass" : "review",
    severity: "low",
    evidence: hasSubject ? "subject field present" : "subject field missing",
    recommendation: hasSubject
      ? "A subject field can keep lead notifications recognizable."
      : "Consider a hidden subject field so agency/client notifications are easy to triage."
  });
}

function checkHoneypot({ namedControls, config }) {
  const honeypot = findControlByName(namedControls, config.fields.honeypotName);
  if (!honeypot) {
    return makeCheck({
      id: "honeypot",
      title: "Anti-spam honeypot",
      status: "review",
      severity: "medium",
      evidence: `${config.fields.honeypotName} not found`,
      recommendation: "Add a hidden honeypot field named _gotcha or document a Formspree dashboard spam rule."
    });
  }

  const hiddenEnough = isHiddenControl(honeypot);
  const emptyValue = !clean(honeypot.value);
  const notRequired = !honeypot.required;
  const status = hiddenEnough && emptyValue && notRequired ? "pass" : "review";
  return makeCheck({
    id: "honeypot",
    title: "Anti-spam honeypot",
    status,
    severity: status === "pass" ? "low" : "medium",
    evidence: `hidden=${hiddenEnough}; empty=${emptyValue}; required=${honeypot.required}`,
    recommendation: status === "pass"
      ? "Honeypot field is present, hidden, empty, and optional."
      : "Keep _gotcha hidden from users, empty by default, and never required."
  });
}

function checkAttributionFields({ lowerFieldNames, config }) {
  const present = config.fields.recommendedHiddenFields.filter((field) => lowerFieldNames.has(field.toLowerCase()));
  const missing = config.fields.recommendedHiddenFields.filter((field) => !lowerFieldNames.has(field.toLowerCase()));
  return makeCheck({
    id: "campaign-attribution-fields",
    title: "Campaign attribution fields",
    status: missing.length <= 1 ? "pass" : "review",
    severity: "medium",
    evidence: `Present: ${present.join(", ") || "none"}; missing: ${missing.join(", ") || "none"}`,
    recommendation: missing.length <= 1
      ? "Attribution fields are ready for campaign QA."
      : "Add hidden UTM, landing page, and referrer fields before paid traffic starts."
  });
}

function checkThankYouExpectation({ form, config }) {
  const thankYouUrl = clean(form.attributes[config.reviewAttributes.thankYouUrl]);
  const dashboardReviewed = truthyAttribute(form.attributes[config.reviewAttributes.dashboardRedirectReviewed]);
  const status = thankYouUrl && dashboardReviewed ? "review" : "review";
  return makeCheck({
    id: "thank-you-expectation",
    title: "Thank-you redirect expectation",
    status,
    severity: "medium",
    evidence: thankYouUrl
      ? `Expected: ${thankYouUrl}; dashboard reviewed: ${dashboardReviewed}`
      : "No expected thank-you URL documented in markup",
    recommendation: thankYouUrl && dashboardReviewed
      ? "Static markup documents the expected redirect, but the actual Formspree dashboard setting still needs real-account confirmation."
      : "Document the expected thank-you URL and confirm the redirect setting in the Formspree dashboard."
  });
}

function checkDomainRestriction({ form, config }) {
  const reviewed = truthyAttribute(form.attributes[config.reviewAttributes.restrictDomainReviewed]);
  return makeCheck({
    id: "domain-restriction",
    title: "Domain restriction review",
    status: reviewed ? "review" : "review",
    severity: "medium",
    evidence: `restrict-domain-reviewed=${reviewed}`,
    recommendation: reviewed
      ? "Markup records that domain restriction was reviewed; confirm the setting in Formspree before launch."
      : "Review Formspree's Restrict to Domain setting before sending campaign traffic."
  });
}

function checkLiveSubmissionScope() {
  return makeCheck({
    id: "live-submission-not-run",
    title: "Live submission scope",
    status: "review",
    severity: "medium",
    evidence: "No live POST was sent",
    recommendation: "Run a real Formspree test submission only with an approved test lead and account access."
  });
}

function buildGlobalChecks(forms) {
  if (forms.length === 0) {
    return [
      makeCheck({
        id: "form-present",
        title: "Form present",
        status: "fail",
        severity: "critical",
        evidence: "No form tags found",
        recommendation: "Add the Formspree form markup before reviewing endpoint readiness."
      })
    ];
  }

  return [
    makeCheck({
      id: "form-present",
      title: "Form present",
      status: "pass",
      severity: "low",
      evidence: `${forms.length} form(s) found`,
      recommendation: "Review each Formspree form before launch."
    })
  ];
}

function buildNextSteps(summary) {
  if (summary.failCount > 0) {
    return [
      "Fix failing endpoint, method, or field-name checks before any live traffic.",
      "Run npm run check again and compare the generated report with examples/sample-result.json.",
      "Only then run a real Formspree test submission with approved account access."
    ];
  }

  return [
    "Confirm the Formspree dashboard redirect and domain restriction settings in a real account.",
    "Submit one approved test lead and verify notification delivery, Reply-To behavior, and dashboard capture.",
    "Keep this resource positioned as a static QA checklist until live Formspree testing evidence is added."
  ];
}

function summarizeChecks(checks, scoring) {
  const failCount = checks.filter((check) => check.status === "fail").length;
  const reviewCount = checks.filter((check) => check.status === "review").length;
  const passCount = checks.filter((check) => check.status === "pass").length;
  const score = Math.max(0, 100 - failCount * scoring.failPenalty - reviewCount * scoring.reviewPenalty);
  const status = failCount > 0 ? "fail" : reviewCount > 0 ? "review" : "pass";

  return {
    status,
    score,
    passCount,
    reviewCount,
    failCount
  };
}

function extractControls(html) {
  const controls = [];
  const pattern = /<(input|select|textarea|button)\b([^>]*)>/gi;
  let match;

  while ((match = pattern.exec(html)) !== null) {
    controls.push({
      tag: match[1].toLowerCase(),
      attributes: parseAttributes(match[2])
    });
  }

  return controls;
}

function summarizeControl(control) {
  const attributes = control.attributes;
  return {
    tag: control.tag,
    name: clean(attributes.name),
    type: clean(attributes.type || (control.tag === "textarea" ? "textarea" : "text")).toLowerCase(),
    required: hasBooleanAttribute(attributes, "required"),
    value: clean(attributes.value),
    style: clean(attributes.style),
    className: clean(attributes.class),
    autocomplete: clean(attributes.autocomplete),
    hidden: hasBooleanAttribute(attributes, "hidden")
  };
}

function parseAttributes(attributeText) {
  const attributes = {};
  const pattern = /([:\w-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match;

  while ((match = pattern.exec(attributeText)) !== null) {
    const key = match[1].toLowerCase();
    const value = match[2] ?? match[3] ?? match[4] ?? true;
    attributes[key] = value;
  }

  return attributes;
}

function findControlByName(controls, name) {
  const expected = name.toLowerCase();
  return controls.find((control) => control.name.toLowerCase() === expected);
}

function isHiddenControl(control) {
  const style = control.style.toLowerCase();
  const className = control.className.toLowerCase();
  return control.type === "hidden"
    || control.hidden
    || style.includes("display:none")
    || style.includes("display: none")
    || style.includes("opacity:0")
    || style.includes("opacity: 0")
    || style.includes("position:absolute")
    || style.includes("position: absolute")
    || className.includes("honeypot")
    || className.includes("gotcha");
}

function makeCheck({ id, title, status, severity, evidence, recommendation }) {
  assert(["pass", "review", "fail"].includes(status), `${id} has invalid status`);
  return {
    id,
    title,
    status,
    severity,
    evidence: clean(evidence),
    recommendation: clean(recommendation)
  };
}

function hasBooleanAttribute(attributes, key) {
  return Object.prototype.hasOwnProperty.call(attributes, key) && attributes[key] !== "false";
}

function truthyAttribute(value) {
  return ["true", "yes", "1", true].includes(value);
}

function stringArray(value) {
  assert(Array.isArray(value), "expected an array");
  return value.map((item) => clean(item)).filter(Boolean);
}

function numberOr(value, fallback) {
  return Number.isFinite(value) ? value : fallback;
}

function assertObject(value, message) {
  assert(value && typeof value === "object" && !Array.isArray(value), message);
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function clean(value) {
  return value === undefined || value === null ? "" : String(value).trim();
}
