import { readFile } from "node:fs/promises";
import { createEndpointReview, normalizeChecks, parseForms, readJsonFile, readTextFile, validateEndpointUrl } from "../src/form-endpoint-checker.mjs";
import { collectBasinHiddenFieldValues } from "../snippets/basin-hidden-fields.js";

const root = new URL("../", import.meta.url);
const requiredFiles = [
  "README.md",
  "LICENSE",
  "PRIVACY.md",
  "PUBLISH_BLOCKERS.md",
  "package.json",
  "config/checks.json",
  "docs/setup-checklist.md",
  "examples/sample-form.html",
  "examples/sample-result.json",
  "src/form-endpoint-checker.mjs",
  "scripts/check.mjs",
  "scripts/smoke.mjs",
  "snippets/basin-hidden-fields.js"
];
const localSourceFiles = [
  "src/form-endpoint-checker.mjs",
  "scripts/check.mjs",
  "scripts/smoke.mjs",
  "snippets/basin-hidden-fields.js"
];
const networkPattern = new RegExp([
  "f" + "etch\\s*\\(",
  "XML" + "HttpRequest",
  "send" + "Beacon",
  "Web" + "Socket",
  "Event" + "Source",
  "node:" + "https",
  "node:" + "http",
  "ax" + "ios",
  "got\\s*\\(",
  "undi" + "ci"
].join("|"), "i");
const secretPattern = new RegExp([
  "BASIN_" + "API_" + "KEY",
  "BASIN_" + "WEBHOOK_" + "SECRET",
  "ZAPIER_" + "API_" + "KEY",
  "access_" + "tok" + "en",
  "bearer\\s+[a-z0-9]"
].join("|"), "i");

async function main() {
  const contents = new Map();
  for (const file of requiredFiles) {
    const content = await readText(file);
    contents.set(file, content);
    assert(content.trim().length > 0, `${file} must not be empty`);
  }

  const packageJson = JSON.parse(contents.get("package.json"));
  assert(packageJson.private === true, "package.json must remain private");
  assert(packageJson.type === "module", "package.json must use type=module");
  assert(packageJson.license === "MIT", "package.json must declare MIT license for public resource release");
  assert(packageJson.homepage === "https://a1local.com.au/extensions/", "package.json must include the A1 Local tools homepage");
  assert(packageJson.repository?.url === "https://github.com/a1local/adpages-form-endpoint-qa-kits.git", "package.json must include the public resource repository URL");
  assert(packageJson.scripts?.check, "package.json must define check script");
  assert(packageJson.scripts?.smoke, "package.json must define smoke script");
  assert(!packageJson.dependencies, "kit must not add runtime dependencies");
  assert(!packageJson.devDependencies, "kit must not add dev dependencies");

  const checks = JSON.parse(contents.get("config/checks.json"));
  const normalized = normalizeChecks(checks);
  assert(normalized.endpoint.allowedHosts.includes("usebasin.com"), "endpoint host must include usebasin.com");
  assert(normalized.endpoint.pathPattern.includes("/f/"), "endpoint pattern must target Basin form endpoints");
  assert(checks.requiresBasinAccount === true, "checks must disclose Basin account requirement");
  assert(checks.requiresApiKey === false, "checks must avoid API key requirement");
  assert(checks.requiresWebhookSecret === false, "checks must avoid webhook secret requirement");
  assert(checks.writesDataAutomatically === false, "checks must disclose no automatic writes");
  for (const fieldName of ["name", "email", "message"]) {
    assert(normalized.requiredFieldNames.includes(fieldName), `required fields must include ${fieldName}`);
  }
  for (const fieldName of ["utm_source", "utm_medium", "utm_campaign", "gclid", "workflow_handoff"]) {
    assert(normalized.recommendedFieldNames.includes(fieldName), `recommended fields must include ${fieldName}`);
  }

  const sampleHtml = contents.get("examples/sample-form.html");
  assert(sampleHtml.includes("https://a1local.com.au/extensions/"), "sample form must include visible A1 Local/AdPages attribution link");
  assert(sampleHtml.includes("Basin QA fixture"), "sample form must explain which free resource it demonstrates");
  const forms = parseForms(sampleHtml);
  assert(forms.length === 1, "sample form fixture must contain exactly one form");
  assert(sampleHtml.includes("https://usebasin.com/f/1a2b3c4d5e6f"), "sample form must use a Basin endpoint");
  assert(sampleHtml.includes("data-basin-spam-protection"), "sample form must include Basin spam protection marker");
  assert(sampleHtml.includes("data-zapier-handoff"), "sample form must document Zapier handoff");
  assert(sampleHtml.includes("data-thank-you-url"), "sample form must document thank-you expectation");

  const sampleResult = await readJsonFile(new URL("examples/sample-result.json", root));
  const generated = createEndpointReview({ formHtml: sampleHtml, checks });
  assert(JSON.stringify(generated) === JSON.stringify(sampleResult), "sample result must match generated endpoint review");
  assert(generated.endpoint.isValid === true, "sample endpoint should validate");
  assert(generated.score.fail === 0, "sample result should have zero failures");
  assert(generated.checks.some((item) => item.id === "live_submission" && item.status === "review"), "report must keep live Basin testing as review");
  assert(generated.disclaimers.some((item) => item.includes("no form submission was sent")), "report must disclose no live submission");

  const invalidEndpoint = validateEndpointUrl("http://example.com/f/not-basin", normalized.endpoint);
  assert(invalidEndpoint.isValid === false, "invalid endpoint should fail");
  assert(invalidEndpoint.issues.length >= 2, "invalid endpoint should explain protocol and host issues");

  const hiddenValues = collectBasinHiddenFieldValues({
    locationHref: "https://example.com/landing?utm_source=google&utm_medium=cpc&gclid=abc123",
    referrer: "https://www.google.com/"
  });
  assert(hiddenValues.landing_page_url.includes("utm_source=google"), "snippet must capture landing page URL");
  assert(hiddenValues.referrer_url === "https://www.google.com/", "snippet must capture referrer");
  assert(hiddenValues.utm_source === "google", "snippet must capture UTM source");
  assert(hiddenValues.utm_medium === "cpc", "snippet must capture UTM medium");
  assert(hiddenValues.gclid === "abc123", "snippet must capture gclid");

  for (const file of localSourceFiles) {
    const content = contents.get(file);
    assert(!networkPattern.test(content), `${file} must not make network calls`);
    assert(!secretPattern.test(content), `${file} must not contain credential handling`);
  }

  const readme = contents.get("README.md");
  assert(readme.includes("does not submit test leads"), "README must disclose no live submissions");
  assert(readme.includes("Basin endpoint URL"), "README must mention Basin endpoint URL");
  assert(readme.includes("Zapier"), "README must mention Zapier handoff notes");
  assert(readme.includes("not an official Basin app"), "README must avoid official-app claims");
  assert(readme.includes("https://a1local.com.au/extensions/"), "README must include the A1 Local/AdPages attribution URL");

  const privacy = contents.get("PRIVACY.md");
  assert(privacy.includes("does not make network calls"), "PRIVACY must disclose network behavior");
  assert(privacy.includes("does not require Basin API keys"), "PRIVACY must disclose credential behavior");
  assert(privacy.includes("does not submit forms"), "PRIVACY must disclose no live submissions");

  const blockers = contents.get("PUBLISH_BLOCKERS.md");
  assert(blockers.includes("not ready to be marketed as a Basin app"), "publish blockers must identify current status");
  assert(blockers.includes("No live endpoint submissions"), "publish blockers must block live-submission claims");

  const setup = contents.get("docs/setup-checklist.md");
  assert(setup.includes("action=\"https://usebasin.com/f/"), "setup checklist must include action URL shape");
  assert(setup.includes("method=\"POST\""), "setup checklist must include method guidance");
  assert(setup.includes("Zapier"), "setup checklist must include Zapier handoff guidance");

  console.log(`basin form endpoint checker check ok (${requiredFiles.length} files)`);
}

async function readText(file) {
  return readFile(new URL(file, root), "utf8");
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
