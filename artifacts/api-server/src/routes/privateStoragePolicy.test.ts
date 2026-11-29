import assert from "node:assert/strict";
import test from "node:test";
import { isPrivateBucketResponse } from "./privateStoragePolicy";

test("only explicitly private SOMIREN storage bucket responses are accepted", () => {
  assert.equal(isPrivateBucketResponse({ id: "somiren-private", public: false }), true);
  assert.equal(isPrivateBucketResponse({ id: "somiren-private", public: true }), false);
  assert.equal(isPrivateBucketResponse({ id: "other-bucket", public: false }), false);
  assert.equal(isPrivateBucketResponse({ id: "somiren-private" }), false);
  assert.equal(isPrivateBucketResponse(null), false);
});
