import { createEndpointReview, readJsonFile, readTextFile } from "../src/form-endpoint-checker.mjs";

const root = new URL("../", import.meta.url);

async function main() {
  const checks = await readJsonFile(new URL("config/checks.json", root));
  const formHtml = await readTextFile(new URL("examples/sample-form.html", root));
  const expected = await readJsonFile(new URL("examples/sample-result.json", root));
  const generated = createEndpointReview({ formHtml, checks });

  assert(JSON.stringify(generated) === JSON.stringify(expected), "generated report must match the checked sample");
  assert(generated.platform === "basin", "platform must be basin");
  assert(generated.manualReviewOnly === true, "kit must remain manual-review only");
  assert(generated.doesLiveSubmit === false, "kit must not submit live data");
  assert(generated.endpoint.isValid === true, "sample endpoint should be valid");
  assert(generated.form.method === "POST", "sample form method should be POST");
  assert(generated.score.fail === 0, "sample should have zero failed checks");
  assert(generated.score.readyForLocalReview === true, "sample should be ready for local review");
  assert(generated.checks.some((item) => item.id === "live_submission" && item.status === "review"), "live submission check must stay review-gated");

  console.log("basin form endpoint checker smoke ok");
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
