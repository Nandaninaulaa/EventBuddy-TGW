import { test } from "node:test";
import assert from "node:assert/strict";
import { keepExistingFilter, submissionPageParams } from "../src/utils/submissionFilters.js";

test("page query holds only the track and round filters that are set", () => {
  assert.deepEqual(submissionPageParams(1, { trackId: "", roundId: "" }), { page: 1, limit: 20 });
  assert.deepEqual(submissionPageParams(2, { trackId: "", roundId: "round" }), { page: 2, limit: 20, roundId: "round" });
  assert.deepEqual(submissionPageParams(1, { trackId: "track", roundId: "" }), { page: 1, limit: 20, trackId: "track" });
  assert.deepEqual(submissionPageParams(3, { trackId: "track", roundId: "round" }), {
    page: 3, limit: 20, trackId: "track", roundId: "round",
  });
});

test("a selected filter survives only while its option exists", () => {
  const rounds = [{ _id: "round-1" }, { _id: "round-2" }];
  assert.equal(keepExistingFilter("round-2", rounds), "round-2");
  assert.equal(keepExistingFilter("round-3", rounds), "");
  assert.equal(keepExistingFilter("round-1", []), "");
  assert.equal(keepExistingFilter("", rounds), "");
});
