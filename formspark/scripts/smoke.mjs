import {
  analyzeFormHtml,
  readJsonFile,
  readTextFile
} from "../src/form-endpoint-checker.mjs";
import { buildFormsparkCurlCommand } from "../snippets/browserless-test-plan.mjs";

const root = new URL("../", import.meta.url);

async function main() {
  const config = await readJsonFile(new URL("config/checks.json", root));
  const sampleHtml = await readTextFile(new URL("examples/sample-form.html", root));
  const expected = await readJsonFile(new URL("examples/sample-result.json", root));
  const generated = analyzeFormHtml({ html: sampleHtml, config, source: "examples/sample-form.html" });

  assert(JSON.stringify(generated) === JSON.stringify(expected), "generated sample result must match checked fixture");
  assert(generated.summary.score === 100, "sample form should score 100");
  assert(generated.summary.readyForNoCredentialEchoTest === true, "sample should be ready for the echo test");
  assert(generated.summary.readyForLiveClientEndpoint === false, "sample must not claim live client endpoint readiness");
  assert(generated.forms[0].endpoint.isEchoEndpoint === true, "sample should use the Formspark echo endpoint");
  assert(generated.forms[0].honeypot.present === true, "sample should include honeypot guidance");
  assert(generated.forms[0].redirect.appendDisabled === true, "sample should disable redirect query append");

  const curl = buildFormsparkCurlCommand({
    actionUrl: "https://submit-form.com/echo",
    fields: {
      email: "agency-qa@example.com",
      message: "Checking Formspark payload shape",
      _honeypot: "",
      utm_source: "smoke"
    }
  });
  assert(curl.includes("agency-qa@example.com"), "curl builder should include custom payload");
  assert(curl.includes("https://submit-form.com/echo"), "curl builder should keep no-credential endpoint");

  console.log("formspark form endpoint checker smoke ok");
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
