import { readFile } from "node:fs/promises";

const CONTROL_TAG_PATTERN = /<(input|textarea|select|button)\b[^>]*>/gi;
const FORM_PATTERN = /<form\b([^>]*)>([\s\S]*?)<\/form>/gi;
const DATALESS_INPUT_TYPES = new Set(["submit", "button", "reset", "image"]);
const PASS_SEVERITY_WEIGHT = {
  error: 24,
  warning: 8,
  info: 0
};

export async function readTextFile(filePath) {
  return readFile(filePath, "utf8");
}

export async function readJsonFile(filePath) {
  return JSON.parse(await readTextFile(filePath));
}

export function analyzeFormHtml({ html, config, source = "inline-html" }) {
  assertString(html, "html");
  assertObject(config, "config");
  const forms = extractForms(html);
  const issues = [];

  if (forms.length === 0) {
    issues.push(issue("form-present", "error", "No <form> element was found.", "Add an HTML form before wiring a Formspark action URL."));
  }

  const analyzedForms = forms.map((form, index) => analyzeForm({ form, index, config }));
  for (const form of analyzedForms) {
    issues.push(...form.issues);
  }

  const errorCount = issues.filter((item) => item.severity === "error").length;
  const warningCount = issues.filter((item) => item.severity === "warning").length;
  const infoCount = issues.filter((item) => item.severity === "info").length;
  const score = scoreIssues(issues);

  return {
    kit: config.kit,
    version: config.kitVersion,
    platform: config.platform,
    source,
    manualUseOnly: true,
    disclaimer: "Offline resource-kit result only. This checker does not submit to Formspark, create forms, read accounts, or verify delivery.",
    summary: {
      formsFound: forms.length,
      errorCount,
      warningCount,
      infoCount,
      score,
      readyForNoCredentialEchoTest: forms.length > 0 && errorCount === 0,
      readyForLiveClientEndpoint: false
    },
    forms: analyzedForms.map(({ issues: _issues, ...form }) => form),
    issues,
    passedChecks: buildPassedChecks(analyzedForms, issues),
    browserlessTestPlan: buildBrowserlessTestPlan(analyzedForms[0], config),
    nextSteps: buildNextSteps({ issues, forms: analyzedForms })
  };
}

export function validateFormsparkEndpoint(action, endpointRules) {
  const result = {
    input: clean(action),
    isValid: false,
    isEchoEndpoint: false,
    formId: "",
    problems: []
  };

  if (!result.input) {
    result.problems.push("missing-action");
    return result;
  }

  let url;
  try {
    url = new URL(result.input);
  } catch {
    result.problems.push("invalid-url");
    return result;
  }

  if (url.protocol !== endpointRules.requiredProtocol) {
    result.problems.push("protocol-must-be-https");
  }

  if (url.hostname !== endpointRules.requiredHost) {
    result.problems.push("host-must-be-submit-form.com");
  }

  if (!endpointRules.allowQueryString && url.search) {
    result.problems.push("query-string-not-recommended");
  }

  if (!endpointRules.allowHash && url.hash) {
    result.problems.push("hash-not-recommended");
  }

  const pathSegments = url.pathname.split("/").filter(Boolean);
  if (pathSegments.length !== 1) {
    result.problems.push("path-must-have-one-form-id-segment");
  } else if (`/${pathSegments[0]}` === endpointRules.allowedTestPath) {
    result.isEchoEndpoint = true;
    result.formId = pathSegments[0];
  } else {
    const pattern = new RegExp(endpointRules.formIdPattern);
    if (!pattern.test(pathSegments[0])) {
      result.problems.push("form-id-contains-unexpected-characters");
    }
    result.formId = pathSegments[0];
  }

  result.isValid = result.problems.length === 0;
  return result;
}

export function extractForms(html) {
  const forms = [];
  let match;
  while ((match = FORM_PATTERN.exec(html)) !== null) {
    const attributes = parseAttributes(match[1]);
    const controls = extractControls(match[2]);
    forms.push({
      index: forms.length,
      attributes,
      innerHtml: match[2],
      controls
    });
  }
  return forms;
}

export function parseAttributes(attributeText) {
  const attrs = {};
  const pattern = /([:@A-Za-z0-9_.-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match;
  while ((match = pattern.exec(attributeText || "")) !== null) {
    const name = match[1].toLowerCase();
    attrs[name] = match[2] ?? match[3] ?? match[4] ?? true;
  }
  return attrs;
}

function analyzeForm({ form, index, config }) {
  const issues = [];
  const action = clean(form.attributes.action);
  const method = clean(form.attributes.method || "").toLowerCase();
  const endpoint = validateFormsparkEndpoint(action, config.endpointRules);
  const dataControls = form.controls.filter((control) => shouldSendData(control));
  const namedControls = dataControls.filter((control) => clean(control.name));
  const controlsByName = groupControlsByName(namedControls);
  const requiredNames = config.requiredFieldNames || [];
  const recommendedNames = config.recommendedFieldNames || [];
  const reserved = config.recommendedReservedFields || {};

  if (!endpoint.isValid) {
    issues.push(issue(
      "endpoint-url-shape",
      "error",
      `Form ${index + 1} action is not a clean Formspark endpoint: ${endpoint.problems.join(", ")}.`,
      "Use https://submit-form.com/YOUR_FORM_ID for live tests or https://submit-form.com/echo for no-credential echo tests.",
      { formIndex: index, action }
    ));
  }

  if (method !== "post") {
    issues.push(issue(
      "explicit-post-method",
      "error",
      `Form ${index + 1} should explicitly use method=\"POST\".`,
      "Set method=\"POST\" so the browser submits field values in the request body.",
      { formIndex: index, currentMethod: method || "(missing)" }
    ));
  }

  const missingNameControls = dataControls.filter((control) => !clean(control.name));
  if (missingNameControls.length > 0) {
    issues.push(issue(
      "named-controls",
      "error",
      `Form ${index + 1} has ${missingNameControls.length} data control(s) without a name attribute.`,
      "Give every field that should be submitted a stable name attribute.",
      { formIndex: index, count: missingNameControls.length }
    ));
  }

  for (const field of requiredNames) {
    const controls = controlsByName.get(field.name) || [];
    if (controls.length === 0) {
      issues.push(issue(
        "required-lead-fields",
        "error",
        `Missing required lead field name: ${field.name}.`,
        `Add a field named "${field.name}" for ${field.purpose}`,
        { formIndex: index, field: field.name }
      ));
      continue;
    }

    const matchingControl = controls[0];
    if (field.expectedType && matchingControl.element === "input" && clean(matchingControl.type) !== field.expectedType) {
      issues.push(issue(
        "required-lead-fields",
        "warning",
        `Field "${field.name}" should use type="${field.expectedType}".`,
        "Use the expected HTML input type so browser validation catches obvious mistakes.",
        { formIndex: index, field: field.name, currentType: matchingControl.type }
      ));
    }

    if (field.expectedElement && matchingControl.element !== field.expectedElement) {
      issues.push(issue(
        "required-lead-fields",
        "warning",
        `Field "${field.name}" should be a <${field.expectedElement}>.`,
        "Use a textarea for multi-line enquiry context.",
        { formIndex: index, field: field.name, currentElement: matchingControl.element }
      ));
    }

    if (field.requiredAttribute && matchingControl.required !== true) {
      issues.push(issue(
        "required-lead-fields",
        "warning",
        `Field "${field.name}" should include the required attribute.`,
        "Formspark does not replace front-end validation; keep required fields explicit in HTML.",
        { formIndex: index, field: field.name }
      ));
    }
  }

  const submitControls = form.controls.filter((control) => {
    if (control.element === "button") {
      return clean(control.type || "submit") === "submit";
    }
    return control.element === "input" && clean(control.type) === "submit";
  });
  if (submitControls.length === 0) {
    issues.push(issue(
      "submit-control",
      "error",
      `Form ${index + 1} does not include an explicit submit button.`,
      "Add <button type=\"submit\"> or <input type=\"submit\"> so the form is operable without JavaScript.",
      { formIndex: index }
    ));
  }

  const honeypotNames = new Set(reserved.honeypotOptions || []);
  const honeypot = namedControls.find((control) => honeypotNames.has(control.name));
  if (!honeypot) {
    issues.push(issue(
      "honeypot-guidance",
      "warning",
      "No Formspark honeypot field was found.",
      "Add a hidden _honeypot or _gotcha field, then pair it with a stronger spam provider for production traffic.",
      { formIndex: index }
    ));
  } else {
    const hiddenEnough = isHiddenControl(honeypot);
    if (!hiddenEnough || honeypot.tabindex !== "-1" || honeypot.autocomplete !== "off") {
      issues.push(issue(
        "honeypot-guidance",
        "warning",
        "Honeypot field exists but should be hidden, removed from tab order, and autocomplete-disabled.",
        "Use style=\"display:none\", tabindex=\"-1\", and autocomplete=\"off\" for the honeypot field.",
        { formIndex: index, field: honeypot.name }
      ));
    }
  }

  const redirect = firstControl(controlsByName, reserved.redirect);
  const append = firstControl(controlsByName, reserved.disableAppend);
  const errorRedirect = firstControl(controlsByName, reserved.errorRedirect);
  if (!redirect) {
    issues.push(issue(
      "redirect-expectations",
      "warning",
      "No _redirect field was found; successful submits will use the default Formspark feedback page.",
      "Add a hidden _redirect field for the intended thank-you page when the live form is ready.",
      { formIndex: index }
    ));
  } else if (!isHttpsUrl(redirect.value)) {
    issues.push(issue(
      "redirect-expectations",
      "warning",
      "_redirect should be an absolute HTTPS thank-you URL.",
      "Use a full https:// URL so production redirects are unambiguous.",
      { formIndex: index, value: redirect.value }
    ));
  }

  if (redirect && clean(append?.value).toLowerCase() !== "false") {
    issues.push(issue(
      "redirect-expectations",
      "warning",
      "Formspark can append submitted entries to custom redirect URLs unless _append=false is set.",
      "Add <input type=\"hidden\" name=\"_append\" value=\"false\"> if thank-you pages should not receive lead data in the query string.",
      { formIndex: index }
    ));
  }

  if (errorRedirect && !isHttpsUrl(errorRedirect.value)) {
    issues.push(issue(
      "redirect-expectations",
      "warning",
      "_error should be an absolute HTTPS error URL.",
      "Use a full https:// URL for the failed-submit destination.",
      { formIndex: index, value: errorRedirect.value }
    ));
  }

  const missingRecommended = recommendedNames.filter((name) => !controlsByName.has(name));
  if (missingRecommended.length > 0) {
    issues.push(issue(
      "recommended-field-coverage",
      "info",
      `Recommended fields not found: ${missingRecommended.join(", ")}.`,
      "Add these fields when the client needs CRM attribution, source context, or richer lead qualification.",
      { formIndex: index, missingRecommended }
    ));
  }

  return {
    formIndex: index,
    action,
    method: method || "(missing)",
    endpoint,
    dataFieldNames: Array.from(controlsByName.keys()).sort(),
    requiredFieldStatus: requiredNames.map((field) => {
      const control = firstControl(controlsByName, field.name);
      return {
        name: field.name,
        present: Boolean(control),
        requiredAttribute: Boolean(control?.required),
        type: clean(control?.type),
        element: clean(control?.element)
      };
    }),
    honeypot: honeypot
      ? {
          present: true,
          name: honeypot.name,
          hidden: isHiddenControl(honeypot),
          tabindex: clean(honeypot.tabindex),
          autocomplete: clean(honeypot.autocomplete)
        }
      : { present: false },
    redirect: redirect
      ? {
          present: true,
          url: clean(redirect.value),
          appendDisabled: clean(append?.value).toLowerCase() === "false",
          errorUrl: clean(errorRedirect?.value)
        }
      : { present: false },
    submitControlPresent: submitControls.length > 0,
    issues
  };
}

function extractControls(innerHtml) {
  const controls = [];
  let match;
  while ((match = CONTROL_TAG_PATTERN.exec(innerHtml)) !== null) {
    const element = match[1].toLowerCase();
    const attributes = parseAttributes(match[0]);
    controls.push({
      element,
      name: clean(attributes.name),
      type: clean(attributes.type || (element === "button" ? "submit" : "text")).toLowerCase(),
      value: clean(attributes.value),
      required: attributes.required === true || attributes.required === "required",
      hidden: attributes.hidden === true || attributes.hidden === "hidden",
      style: clean(attributes.style),
      className: clean(attributes.class),
      tabindex: clean(attributes.tabindex),
      autocomplete: clean(attributes.autocomplete).toLowerCase(),
      raw: match[0]
    });
  }
  return controls;
}

function shouldSendData(control) {
  if (control.element === "button") {
    return false;
  }
  if (control.element === "input" && DATALESS_INPUT_TYPES.has(clean(control.type))) {
    return false;
  }
  return true;
}

function groupControlsByName(controls) {
  const map = new Map();
  for (const control of controls) {
    const name = clean(control.name);
    if (!name) {
      continue;
    }
    if (!map.has(name)) {
      map.set(name, []);
    }
    map.get(name).push(control);
  }
  return map;
}

function firstControl(controlsByName, name) {
  if (!name) {
    return undefined;
  }
  return controlsByName.get(name)?.[0];
}

function isHiddenControl(control) {
  const style = clean(control.style).replace(/\s+/g, "").toLowerCase();
  const className = clean(control.className).toLowerCase();
  return control.hidden === true
    || control.type === "hidden"
    || style.includes("display:none")
    || style.includes("visibility:hidden")
    || className.includes("visually-hidden")
    || className.includes("sr-only");
}

function buildPassedChecks(forms, issues) {
  const issueIds = new Set(issues.map((item) => item.id));
  const passed = [];
  for (const id of [
    "endpoint-url-shape",
    "explicit-post-method",
    "named-controls",
    "required-lead-fields",
    "submit-control",
    "honeypot-guidance",
    "redirect-expectations"
  ]) {
    if (!issueIds.has(id)) {
      passed.push(id);
    }
  }
  if (forms.length > 0) {
    passed.push("form-present");
  }
  return passed.sort();
}

function buildBrowserlessTestPlan(form, config) {
  const action = clean(form?.action || `https://${config.endpointRules.requiredHost}${config.endpointRules.allowedTestPath}`);
  const safeAction = action.includes("submit-form.com/") ? action : `https://${config.endpointRules.requiredHost}${config.endpointRules.allowedTestPath}`;
  return {
    noCredentialEndpoint: `https://${config.endpointRules.requiredHost}${config.endpointRules.allowedTestPath}`,
    liveEndpointPlaceholder: "https://submit-form.com/YOUR_FORM_ID",
    notes: [
      "The echo endpoint is suitable for a browserless payload-shape test and does not require Formspark credentials.",
      "Do not run live client endpoint tests until the form owner approves the submission and inbox destination.",
      "The local checker never executes these commands."
    ],
    curl: [
      "curl -i 'https://submit-form.com/echo' \\",
      "  -X POST \\",
      "  -H 'Accept: application/json' \\",
      "  -H 'Content-Type: application/json' \\",
      "  --data '{\"email\":\"qa@example.com\",\"name\":\"QA Tester\",\"message\":\"Formspark echo test\",\"_honeypot\":\"\",\"utm_source\":\"local-check\"}'"
    ].join("\n"),
    browserlessFormAction: safeAction
  };
}

function buildNextSteps({ issues, forms }) {
  const steps = [];
  if (issues.some((item) => item.severity === "error")) {
    steps.push("Fix the error-level HTML issues before testing against the Formspark echo endpoint.");
  } else if (forms.length > 0) {
    steps.push("Run the no-credential echo curl command to confirm payload shape before replacing /echo with a live form id.");
  }
  steps.push("Create or confirm the real Formspark form, replace /echo with the copied action URL, and send one owner-approved test submission.");
  steps.push("Verify the notification email or dashboard entry, thank-you redirect, spam handling, and CRM handoff before client traffic goes live.");
  return steps;
}

function scoreIssues(issues) {
  const deductions = issues.reduce((total, item) => total + (PASS_SEVERITY_WEIGHT[item.severity] ?? 0), 0);
  return Math.max(0, 100 - deductions);
}

function isHttpsUrl(value) {
  try {
    return new URL(clean(value)).protocol === "https:";
  } catch {
    return false;
  }
}

function issue(id, severity, message, recommendation, details = {}) {
  return {
    id,
    severity,
    message,
    recommendation,
    details
  };
}

function clean(value) {
  return String(value ?? "").trim();
}

function assertObject(value, name) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new TypeError(`${name} must be an object`);
  }
}

function assertString(value, name) {
  if (typeof value !== "string") {
    throw new TypeError(`${name} must be a string`);
  }
}
