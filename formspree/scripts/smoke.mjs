import { createEndpointReport, readJsonFile, readTextFile } from "../src/form-endpoint-checker.mjs";

const root = new URL("../", import.meta.url);

async function main() {
  const [config, html, expected] = await Promise.all([
    readJsonFile(new URL("config/checks.json", root)),
    readTextFile(new URL("examples/sample-form.html", root)),
    readJsonFile(new URL("examples/sample-result.json", root))
  ]);

  const generated = createEndpointReport({ html, config, sourcePath: "examples/sample-form.html" });
  assert(JSON.stringify(generated) === JSON.stringify(expected), "generated report must match sample-result.json");
  assert(generated.summary.status === "review", "static sample should still require dashboard/live review");
  assert(generated.summary.score === 85, "sample score should stay deterministic");
  assert(generated.forms[0].endpoint.normalizedUrl === "https://formspree.io/f/xwkgyqpr", "endpoint URL should normalize");
  assert(generated.forms[0].checks.every((check) => check.status !== "fail"), "sample should have no failing checks");

  const missingEmail = createEndpointReport({
    html: `<form action="https://formspree.io/f/abc123" method="POST"><textarea name="message"></textarea></form>`,
    config,
    sourcePath: "missing-email.html"
  });
  assert(missingEmail.summary.status === "fail", "missing email should fail the reply-to check");

  console.log("formspree form endpoint checker smoke ok");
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
