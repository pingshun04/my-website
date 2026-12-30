const encoder = new TextEncoder();

export class CloudinaryError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.name = "CloudinaryError";
    this.status = status;
  }
}

function getCredentials(env) {
  const { CLOUDINARY_CLOUD_NAME: cloudName, CLOUDINARY_API_KEY: apiKey, CLOUDINARY_API_SECRET: apiSecret } = env;
  if (!cloudName || !apiKey || !apiSecret) {
    throw new CloudinaryError("Cloudinary photo storage is not configured.", 503);
  }
  return { cloudName, apiKey, apiSecret };
}

export async function cloudinarySignature(parameters, apiSecret) {
  const parameterString = Object.entries(parameters)
    .filter(([key, value]) => key !== "file" && key !== "api_key" && key !== "signature" && value !== undefined && value !== null)
    .sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)
    .map(([key, value]) => `${key}=${value}`)
    .join("&");
  const data = encoder.encode(`${parameterString}${apiSecret}`);
  const digest = await crypto.subtle.digest("SHA-1", data);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

async function postCloudinaryForm(endpoint, fields) {
  const response = await fetch(endpoint, { method: "POST", body: fields });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result || result.error) {
    const message = result?.error?.message || `Cloudinary returned HTTP ${response.status}.`;
    throw new CloudinaryError(`Cloudinary request failed: ${message}`);
  }
  return result;
}

export async function uploadCloudinaryImage(file, publicId, env) {
  const { cloudName, apiKey, apiSecret } = getCredentials(env);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const parameters = { public_id: publicId, timestamp };
  const fields = new FormData();
  fields.append("file", file, file.name);
  fields.append("public_id", publicId);
  fields.append("timestamp", timestamp);
  fields.append("api_key", apiKey);
  fields.append("signature", await cloudinarySignature(parameters, apiSecret));

  const result = await postCloudinaryForm(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`,
    fields
  );
  if (typeof result.public_id !== "string" || typeof result.secure_url !== "string") {
    throw new CloudinaryError("Cloudinary upload response did not include the expected image identifiers.");
  }
  return { publicId: result.public_id, secureUrl: result.secure_url };
}

export async function deleteCloudinaryImage(publicId, env) {
  const { cloudName, apiKey, apiSecret } = getCredentials(env);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const parameters = { invalidate: "true", public_id: publicId, timestamp };
  const fields = new FormData();
  fields.append("public_id", publicId);
  fields.append("invalidate", "true");
  fields.append("timestamp", timestamp);
  fields.append("api_key", apiKey);
  fields.append("signature", await cloudinarySignature(parameters, apiSecret));

  const result = await postCloudinaryForm(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/destroy`,
    fields
  );
  if (result.result !== "ok" && result.result !== "not found") {
    throw new CloudinaryError("Cloudinary did not confirm image deletion.");
  }
}
