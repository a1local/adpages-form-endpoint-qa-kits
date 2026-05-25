import { readFile } from "node:fs/promises";
import { createEndpointReport, normalizeConfig, readJsonFile, readTextFile } from "../src/form-endpoint-checker.mjs";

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
  "snippets/formspree-endpoint-review.js"
];
const localSourceFiles = [
  "src/form-endpoint-checker.mjs",
  "scripts/check.mjs",
  "scripts/smoke.mjs",
  "snippets/formspree-endpoint-review.js"
];
const networkPattern = new RegExp([
  "f" + "etch\\s*\\(",
  "XML" + "HttpRequest",
  "send" + "Beacon",
  "Web" + "Socket",
  "Event" + "Source",
  "node:" + "https",
  "node:" + "http",
  "formspree\\.io\\/forms\\/api",
  "api\\.formspree\\.io"
].join("|"), "i");
const secretPattern = new RegExp([
  "FORMSPREE_" + "API_" + "KEY",
  "FORM" + "SPREE_" + "TOKEN",
  "access_" + "tok" + "en",
  "refresh_" + "tok" + "en",
  "client_" + "secret"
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

  const config = JSON.parse(contents.get("config/checks.json"));
  const normalized = normalizeConfig(config);
  assert(normalized.kit === "adpages-formspree-form-endpoint-checker", "normalized kit mismatch");
  assert(config.manualReviewOnly === true, "config must remain manual review only");
  assert(config.requiresFormspreeApi === false, "config must avoid Formspree API requirements");
  assert(config.performsLiveSubmission === false, "config must not perform live submissions");
  assert(config.requiresOAuth === false, "config must avoid OAuth");
  assert(config.requiresSecrets === false, "config must avoid secrets");
  assert(config.writesDataAutomatically === false, "config must disclose no automatic writes");
  assert(config.officialDocs.some((url) => url.includes("formspree.io/html")), "config should cite Formspree HTML endpoint docs");
  assert(config.officialDocs.some((url) => url.includes("Honeypot-spam-filtering")), "config should cite Formspree honeypot docs");

  const html = contents.get("examples/sample-form.html");
  assert(html.includes("https://a1local.com.au/extensions/"), "sample form must include visible A1 Local/AdPages attribution link");
  assert(html.includes("Formspree QA fixture"), "sample form must explain which free resource it demonstrates");
  const expected = await readJsonFile(new URL("examples/sample-result.json", root));
  const generated = createEndpointReport({ html, config, sourcePath: "examples/sample-form.html" });
  assert(JSON.stringify(generated) === JSON.stringify(expected), "sample result must match generated endpoint report");
  assert(generated.forms.length === 1, "sample should contain one form");
  assert(generated.summary.status === "review", "sample should require real-account review");
  assert(generated.summary.failCount === 0, "sample should have no failing checks");
  assert(generated.summary.reviewCount === 3, "sample should keep dashboard/live-submission checks in review");
  assert(generated.forms[0].endpoint.kind === "modern-formspree-endpoint", "sample endpoint should use /f/{form_id}");
  assert(generated.forms[0].checks.some((check) => check.id === "method-post" && check.status === "pass"), "method check missing");
  assert(generated.forms[0].checks.some((check) => check.id === "reply-to-email" && check.status === "pass"), "reply-to check missing");
  assert(generated.forms[0].checks.some((check) => check.id === "honeypot" && check.status === "pass"), "honeypot check missing");
  assert(generated.forms[0].checks.some((check) => check.id === "thank-you-expectation" && check.status === "review"), "thank-you review missing");
  assert(generated.forms[0].checks.some((check) => check.id === "live-submission-not-run" && check.status === "review"), "live submission caveat missing");

  const broken = createEndpointReport({
    html: `<form action="http://formspree.io/email@example.com" method="GET"><input name="Email"></form>`,
    config,
    sourcePath: "broken-inline.html"
  });
  assert(broken.summary.status === "fail", "broken form should fail");
  assert(broken.forms[0].checks.some((check) => check.id === "method-post" && check.status === "fail"), "broken method should fail");
  assert(broken.forms[0].checks.some((check) => check.id === "required-field-names" && check.status === "fail"), "broken required fields should fail");

  for (const file of localSourceFiles) {
    const content = contents.get(file);
    assert(!networkPattern.test(content), `${file} must not make network calls`);
    assert(!secretPattern.test(content), `${file} must not contain credential handling`);
  }

  const readme = contents.get("README.md");
  assert(readme.includes("does not submit forms"), "README must disclose no live submissions");
  assert(readme.includes("does not call the Formspree API"), "README must disclose no API calls");
  assert(readme.includes("not an official Formspree app"), "README must avoid app ambiguity");
  assert(readme.includes("https://a1local.com.au/extensions/"), "README must include the A1 Local/AdPages attribution URL");
  assert(readme.includes("Formspree dashboard"), "README must explain dashboard checks");

  const privacy = contents.get("PRIVACY.md");
  assert(privacy.includes("does not make network calls"), "PRIVACY must disclose network behavior");
  assert(privacy.includes("does not require Formspree API keys"), "PRIVACY must disclose credential behavior");
  assert(privacy.includes("does not submit forms"), "PRIVACY must disclose no form submissions");

  const blockers = contents.get("PUBLISH_BLOCKERS.md");
  assert(blockers.includes("not ready to be marketed as a live endpoint tester"), "publish blockers must identify current scope");
  assert(blockers.includes("Real Formspree account testing"), "publish blockers must require real account testing");
  assert(blockers.includes("No live POST requests"), "publish blockers must block live submission claims");

  const checklist = contents.get("docs/setup-checklist.md");
  assert(checklist.includes("https://formspree.io/f/{form_id}"), "setup checklist must include endpoint shape");
  assert(checklist.includes("_gotcha"), "setup checklist must include honeypot guidance");
  assert(checklist.includes("thank-you"), "setup checklist must include thank-you guidance");

  console.log(`formspree form endpoint checker check ok (${requiredFiles.length} files)`);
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
