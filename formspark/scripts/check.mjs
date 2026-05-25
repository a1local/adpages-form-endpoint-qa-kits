import { readFile } from "node:fs/promises";
import {
  analyzeFormHtml,
  readJsonFile,
  readTextFile,
  validateFormsparkEndpoint
} from "../src/form-endpoint-checker.mjs";
import { buildFormsparkCurlCommand, buildFormsparkFetchInstructions } from "../snippets/browserless-test-plan.mjs";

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
  "snippets/browserless-test-plan.mjs"
];
const localSourceFiles = [
  "src/form-endpoint-checker.mjs",
  "scripts/check.mjs",
  "scripts/smoke.mjs",
  "snippets/browserless-test-plan.mjs"
];
const networkExecutionPattern = new RegExp([
  "f" + "etch\\s*\\(",
  "XML" + "HttpRequest",
  "send" + "Beacon",
  "Web" + "Socket",
  "Event" + "Source",
  "node:" + "https",
  "node:" + "http",
  "https\\.request",
  "http\\.request"
].join("|"), "i");
const secretPattern = new RegExp([
  "FORM" + "SPARK_" + "API_" + "KEY",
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
  assert(packageJson.scripts?.check?.includes("node scripts/check.mjs"), "package.json must define check script");
  assert(packageJson.scripts?.smoke === "node scripts/smoke.mjs", "package.json must define smoke script");
  assert(!packageJson.dependencies, "kit must not add runtime dependencies");
  assert(!packageJson.devDependencies, "kit must not add dev dependencies");

  const config = JSON.parse(contents.get("config/checks.json"));
  assert(config.kit === "adpages-formspark-form-endpoint-checker", "config.kit mismatch");
  assert(config.platform === "formspark", "config.platform must be formspark");
  assert(config.manualSetupOnly === true, "config must stay manual setup only");
  assert(config.requiresApiKey === false, "config must avoid API keys");
  assert(config.requiresOAuth === false, "config must avoid OAuth");
  assert(config.performsNetworkRequests === false, "config must disclose no local network requests");
  assert(config.writesDataAutomatically === false, "config must disclose no automatic writes");
  assert(config.endpointRules.requiredHost === "submit-form.com", "endpoint host must match Formspark docs");
  assert(config.endpointRules.allowedTestPath === "/echo", "config must include no-credential echo endpoint");
  assert(config.requiredFieldNames.some((field) => field.name === "email"), "config must require email");
  assert(config.requiredFieldNames.some((field) => field.name === "message"), "config must require message");
  assert(config.recommendedReservedFields.honeypotOptions.includes("_honeypot"), "config must include _honeypot guidance");
  assert(config.recommendedReservedFields.honeypotOptions.includes("_gotcha"), "config must include _gotcha guidance");

  const validEndpoint = validateFormsparkEndpoint("https://submit-form.com/echo", config.endpointRules);
  assert(validEndpoint.isValid === true, "echo endpoint should validate");
  assert(validEndpoint.isEchoEndpoint === true, "echo endpoint should be identified");
  const liveEndpoint = validateFormsparkEndpoint("https://submit-form.com/abc_123", config.endpointRules);
  assert(liveEndpoint.isValid === true, "live endpoint shape should validate");
  const badEndpoint = validateFormsparkEndpoint("http://example.com/form", config.endpointRules);
  assert(badEndpoint.isValid === false, "bad endpoint shape should fail validation");

  const sampleHtml = contents.get("examples/sample-form.html");
  assert(sampleHtml.includes("https://a1local.com.au/extensions/"), "sample form must include visible A1 Local/AdPages attribution link");
  assert(sampleHtml.includes("Formspark QA fixture"), "sample form must explain which free resource it demonstrates");
  const expected = JSON.parse(contents.get("examples/sample-result.json"));
  const generated = analyzeFormHtml({ html: sampleHtml, config, source: "examples/sample-form.html" });
  assert(JSON.stringify(generated) === JSON.stringify(expected), "sample result must match generated checker output");
  assert(generated.summary.readyForNoCredentialEchoTest === true, "sample should be ready for no-credential echo test");
  assert(generated.summary.readyForLiveClientEndpoint === false, "sample must not claim live endpoint readiness");
  assert(generated.browserlessTestPlan.curl.includes("https://submit-form.com/echo"), "result must include echo curl plan");

  const broken = analyzeFormHtml({
    html: "<form action=\"http://example.com\"><input type=\"text\"><button>Send</button></form>",
    config,
    source: "broken-inline"
  });
  assert(broken.summary.errorCount >= 3, "broken form should produce error-level findings");
  assert(broken.issues.some((item) => item.id === "endpoint-url-shape"), "broken form should flag endpoint");
  assert(broken.issues.some((item) => item.id === "explicit-post-method"), "broken form should flag method");
  assert(broken.issues.some((item) => item.id === "named-controls"), "broken form should flag unnamed controls");

  const curl = buildFormsparkCurlCommand();
  assert(curl.includes("curl -i 'https://submit-form.com/echo'"), "snippet should build no-credential echo curl command");
  assert(curl.includes("--data"), "snippet should include payload data");
  const fetchInstructions = buildFormsparkFetchInstructions();
  assert(fetchInstructions.includes("node --input-type=module"), "snippet should include browserless Node instructions");
  assert(fetchInstructions.includes("response = await"), "fetch snippet should be instructional text only");

  for (const file of localSourceFiles) {
    const content = contents.get(file);
    if (file !== "snippets/browserless-test-plan.mjs") {
      assert(!networkExecutionPattern.test(content), `${file} must not execute network calls`);
    }
    assert(!secretPattern.test(content), `${file} must not contain credential handling`);
  }

  const readme = contents.get("README.md");
  assert(readme.includes("not a Formspark app"), "README must avoid marketplace ambiguity");
  assert(readme.includes("does not submit to Formspark"), "README must disclose local-only behavior");
  assert(readme.includes("https://a1local.com.au/extensions/"), "README must include the A1 Local/AdPages attribution URL");
  assert(readme.includes("https://submit-form.com/echo"), "README must include echo test endpoint");
  assert(readme.includes("_append"), "README must explain redirect append behavior");
  assert(readme.includes("_honeypot"), "README must include honeypot guidance");
  assert(readme.includes("real Formspark testing"), "README must disclose live-testing gap");
  assert(readme.includes("https://documentation.formspark.io/setup/"), "README must link to Formspark setup docs");

  const privacy = contents.get("PRIVACY.md");
  assert(privacy.includes("does not make network calls"), "PRIVACY must disclose network behavior");
  assert(privacy.includes("does not require Formspark API keys"), "PRIVACY must disclose credential behavior");

  const blockers = contents.get("PUBLISH_BLOCKERS.md");
  assert(blockers.includes("not ready to be marketed as a Formspark app"), "publish blockers must identify current status");
  assert(blockers.includes("No real Formspark account validation"), "publish blockers must block live claims");

  const setupChecklist = contents.get("docs/setup-checklist.md");
  assert(setupChecklist.includes("method=\"POST\""), "setup checklist must include explicit POST guidance");
  assert(setupChecklist.includes("curl -i 'https://submit-form.com/echo'"), "setup checklist must include browserless curl test");
  assert(setupChecklist.includes("_redirect"), "setup checklist must include redirect guidance");

  console.log(`formspark form endpoint checker check ok (${requiredFiles.length} files)`);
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
