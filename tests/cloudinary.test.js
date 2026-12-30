import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import {
  cloudinarySignature,
  deleteCloudinaryImage,
  uploadCloudinaryImage
} from "../worker/cloudinary.js";

const credentials = {
  CLOUDINARY_CLOUD_NAME: "test-cloud",
  CLOUDINARY_API_KEY: "test-key",
  CLOUDINARY_API_SECRET: "test-secret"
};

test("Cloudinary signing and image API requests keep the API secret server-side", async () => {
  const expectedSignature = createHash("sha1")
    .update("public_id=vehicles/test/photo&timestamp=12345test-secret")
    .digest("hex");
  assert.equal(await cloudinarySignature({
    timestamp: "12345",
    public_id: "vehicles/test/photo",
    api_key: "test-key",
    file: "ignored",
    signature: "ignored"
  }, "test-secret"), expectedSignature);

  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url: String(url), fields: options.body });
    if (String(url).endsWith("/image/upload")) {
      return Response.json({
        public_id: "vehicles/test/photo",
        secure_url: "https://res.cloudinary.com/test-cloud/image/upload/vehicles/test/photo"
      });
    }
    return Response.json({ result: "ok" });
  };

  try {
    const file = new File(["image"], "truck.png", { type: "image/png" });
    const uploaded = await uploadCloudinaryImage(file, "vehicles/test/photo", credentials);
    assert.equal(uploaded.publicId, "vehicles/test/photo");
    assert.equal(uploaded.secureUrl, "https://res.cloudinary.com/test-cloud/image/upload/vehicles/test/photo");
    assert.equal(calls[0].url, "https://api.cloudinary.com/v1_1/test-cloud/image/upload");
    assert.equal(calls[0].fields.get("api_key"), "test-key");
    assert.equal(calls[0].fields.get("signature"), await cloudinarySignature({
      public_id: "vehicles/test/photo",
      timestamp: calls[0].fields.get("timestamp")
    }, "test-secret"));
    assert.equal(calls[0].fields.has("api_secret"), false);

    await deleteCloudinaryImage("vehicles/test/photo", credentials);
    assert.equal(calls[1].url, "https://api.cloudinary.com/v1_1/test-cloud/image/destroy");
    assert.equal(calls[1].fields.get("invalidate"), "true");
    assert.equal(calls[1].fields.get("signature"), await cloudinarySignature({
      invalidate: "true",
      public_id: "vehicles/test/photo",
      timestamp: calls[1].fields.get("timestamp")
    }, "test-secret"));
    assert.equal(calls[1].fields.has("api_secret"), false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Cloudinary refuses uploads when server credentials are missing", async () => {
  await assert.rejects(
    uploadCloudinaryImage(new File(["image"], "truck.png", { type: "image/png" }), "photo", {}),
    /Cloudinary photo storage is not configured/
  );
});
