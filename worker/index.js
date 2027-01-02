import { CloudinaryError, deleteCloudinaryImage, uploadCloudinaryImage } from "./cloudinary.js";

const encoder = new TextEncoder();
const PASSWORD_ITERATIONS = 100000;
const SESSION_SECONDS = 60 * 60 * 24 * 7;
const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
const ALLOWED_PHOTO_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...headers
    }
  });
}

function fail(message, status = 400) {
  return json({ error: message }, status);
}

function randomId() {
  return crypto.randomUUID();
}

function bytesToBase64(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToBytes(value) {
  return Uint8Array.from(atob(value), character => character.charCodeAt(0));
}

function constantTimeEqual(left, right) {
  const leftBytes = encoder.encode(left);
  const rightBytes = encoder.encode(right);
  let difference = leftBytes.length ^ rightBytes.length;
  const length = Math.max(leftBytes.length, rightBytes.length);
  for (let index = 0; index < length; index += 1) {
    difference |= (leftBytes[index] || 0) ^ (rightBytes[index] || 0);
  }
  return difference === 0;
}

async function digest(value) {
  const result = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return bytesToBase64(new Uint8Array(result));
}

async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const result = await crypto.subtle.deriveBits({
    name: "PBKDF2",
    hash: "SHA-256",
    salt,
    iterations: PASSWORD_ITERATIONS
  }, key, 256);
  return `pbkdf2-sha256$${PASSWORD_ITERATIONS}$${bytesToBase64(salt)}$${bytesToBase64(new Uint8Array(result))}`;
}

async function verifyPassword(password, storedHash) {
  const [algorithm, iterationsValue, saltValue, expectedValue] = storedHash.split("$");
  if (algorithm !== "pbkdf2-sha256" || !iterationsValue || !saltValue || !expectedValue) {
    return false;
  }
  const iterations = Number(iterationsValue);
  if (!Number.isInteger(iterations) || iterations !== PASSWORD_ITERATIONS) {
    return false;
  }
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const result = await crypto.subtle.deriveBits({
    name: "PBKDF2",
    hash: "SHA-256",
    salt: base64ToBytes(saltValue),
    iterations
  }, key, 256);
  return constantTimeEqual(
    bytesToBase64(new Uint8Array(result)),
    expectedValue
  );
}

function getCookie(request, name) {
  const cookie = request.headers.get("Cookie") || "";
  const entry = cookie.split(";").map(value => value.trim()).find(value => value.startsWith(`${name}=`));
  return entry ? decodeURIComponent(entry.slice(name.length + 1)) : null;
}

function cookieHeader(value, maxAge) {
  return `admin_session=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
}

function requireSameOrigin(request) {
  const origin = request.headers.get("Origin");
  return origin && new URL(origin).origin === new URL(request.url).origin;
}

async function getAdmin(request, env) {
  const token = getCookie(request, "admin_session");
  if (!token) return null;
  const tokenHash = await digest(token);
  return env.DB.prepare(
    `SELECT a.id, a.username, a.role
     FROM admin_sessions s
     JOIN admins a ON a.id = s.admin_id
     WHERE s.token_hash = ? AND s.expires_at > unixepoch() AND a.active = 1`
  ).bind(tokenHash).first();
}

async function requireAdmin(request, env) {
  const admin = await getAdmin(request, env);
  return admin || null;
}

function validUsername(value) {
  return typeof value === "string" && /^[A-Za-z0-9._-]{3,32}$/.test(value);
}

function validPassword(value) {
  return typeof value === "string" && value.length >= 12 && value.length <= 128;
}

function isAccountManager(admin) {
  return admin.role === "superadmin" && admin.username === "YLMOTOR";
}

function validateHistoryItem(input) {
  const fields = {
    customer: 160,
    vehicle: 160,
    truck_condition: 120,
    truck_capacity: 120,
    transmission: 120,
    engine_capacity: 120,
    body_length: 120,
    body_type: 240
  };
  if (!input || typeof input !== "object" || Array.isArray(input)) return "Invalid history item.";
  for (const [field, maxLength] of Object.entries(fields)) {
    if ((field === "transmission" || field === "engine_capacity") && input[field] === undefined) continue;
    if (typeof input[field] !== "string" || input[field].length > maxLength) {
      return `Invalid ${field.replace("_", " ")}.`;
    }
  }
  if (!input.customer.trim() || !input.vehicle.trim()) return "Customer and vehicle are required.";
  return null;
}

function normalizeHistoryItem(input) {
  return {
    customer: input.customer.trim(),
    vehicle: input.vehicle.trim(),
    truck_condition: input.truck_condition.trim(),
    truck_capacity: input.truck_capacity.trim(),
    transmission: input.transmission?.trim() || "",
    engine_capacity: input.engine_capacity?.trim() || "",
    body_length: input.body_length.trim(),
    body_type: input.body_type.trim()
  };
}

function validateVehicle(input) {
  const textFields = ["brand", "title", "vehicle_type", "description", "specs"];
  if (!input || typeof input !== "object" || Array.isArray(input)) return "Invalid vehicle data.";
  for (const field of textFields) {
    const maxLength = field === "description" ? 5000 : 240;
    if (typeof input[field] !== "string" || input[field].length > maxLength) {
      return `Invalid ${field.replace("_", " ")}.`;
    }
  }
  if (!input.brand.trim() || !input.title.trim()) return "Brand and title are required.";
  if (!["draft", "available", "sold", "archived"].includes(input.status)) return "Invalid vehicle status.";
  if (!Array.isArray(input.features) || input.features.length > 30 ||
      input.features.some(item => typeof item !== "string" || item.length > 160)) {
    return "Invalid vehicle features.";
  }
  if (!Array.isArray(input.details) || input.details.length > 30 ||
      input.details.some(item => typeof item !== "string" || item.length > 240)) {
    return "Invalid vehicle details.";
  }
  return null;
}

function normalizeVehicle(input) {
  return {
    brand: input.brand.trim(),
    title: input.title.trim(),
    vehicle_type: input.vehicle_type.trim(),
    description: input.description.trim(),
    specs: input.specs.trim(),
    features: input.features.map(value => value.trim()).filter(Boolean),
    details: input.details.map(value => value.trim()).filter(Boolean),
    status: input.status,
    featured: input.featured === true,
    sort_order: Number.isInteger(input.sort_order) ? input.sort_order : 0
  };
}

async function getVehiclePhotos(env, vehicleId) {
  const { results } = await env.DB.prepare(
    `SELECT id, legacy_url, alt_text, sort_order
     FROM vehicle_photos WHERE vehicle_id = ?
     ORDER BY sort_order, id`
  ).bind(vehicleId).all();
  return results.map(photo => ({
    id: photo.id,
    src: photo.legacy_url,
    alt: photo.alt_text,
    sort_order: photo.sort_order
  }));
}

async function getVehicles(env, publicOnly) {
  const query = publicOnly
    ? `SELECT * FROM vehicles WHERE status IN ('available', 'sold')
       ORDER BY featured DESC, sort_order, created_at DESC`
    : `SELECT * FROM vehicles ORDER BY status = 'archived', sort_order, created_at DESC`;
  const { results } = await env.DB.prepare(query).all();
  return Promise.all(results.map(async vehicle => ({
    id: vehicle.id,
    brand: vehicle.brand,
    title: vehicle.title,
    vehicle_type: vehicle.vehicle_type,
    badge_label: vehicle.badge_label,
    description: vehicle.description,
    specs: vehicle.specs,
    features: JSON.parse(vehicle.features_json),
    details: JSON.parse(vehicle.details_json),
    status: vehicle.status,
    featured: Boolean(vehicle.featured),
    sort_order: vehicle.sort_order,
    photos: await getVehiclePhotos(env, vehicle.id)
  })));
}

async function getHistoryPhotos(env, historyId) {
  const { results } = await env.DB.prepare(
    `SELECT id, photo_url, alt_text, sort_order
     FROM history_photos WHERE history_id = ?
     ORDER BY sort_order, id`
  ).bind(historyId).all();
  return results.map(photo => ({
    id: photo.id,
    src: photo.photo_url,
    alt: photo.alt_text,
    sort_order: photo.sort_order
  }));
}

async function getHistoryItems(env) {
  const { results } = await env.DB.prepare(
    `SELECT id, customer, vehicle, truck_condition, truck_capacity, transmission, engine_capacity,
            body_length, body_type
     FROM history_items
     ORDER BY created_at DESC, id`
  ).all();
  return Promise.all(results.map(async item => ({
    ...item,
    photos: await getHistoryPhotos(env, item.id)
  })));
}

async function checkLoginRate(env, username, ip) {
  const record = await env.DB.prepare(
    "SELECT attempts, window_started FROM login_attempts WHERE username = ? AND ip = ?"
  ).bind(username, ip).first();
  if (!record) return false;
  if (Date.now() / 1000 - record.window_started > 900) return false;
  return record.attempts >= 5;
}

async function recordLoginFailure(env, username, ip) {
  await env.DB.prepare(
    `INSERT INTO login_attempts (username, ip, attempts, window_started)
     VALUES (?, ?, 1, unixepoch())
     ON CONFLICT(username, ip) DO UPDATE SET
       attempts = CASE WHEN unixepoch() - window_started > 900 THEN 1 ELSE attempts + 1 END,
       window_started = CASE WHEN unixepoch() - window_started > 900 THEN unixepoch() ELSE window_started END`
  ).bind(username, ip).run();
}

async function login(request, env) {
  if (!requireSameOrigin(request)) return fail("Request origin was rejected.", 403);
  const body = await request.json().catch(() => null);
  if (!body || typeof body.username !== "string" || typeof body.password !== "string") {
    return fail("Enter your username and password.", 400);
  }
  const username = body.username.trim();
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  if (await checkLoginRate(env, username, ip)) return fail("Too many login attempts. Try again in 15 minutes.", 429);

  const admin = await env.DB.prepare(
    "SELECT id, username, password_hash FROM admins WHERE username = ? AND active = 1"
  ).bind(username).first();
  if (!admin || !(await verifyPassword(body.password, admin.password_hash))) {
    await recordLoginFailure(env, username, ip);
    return fail("Incorrect username or password.", 401);
  }

  await env.DB.prepare(
    "DELETE FROM admin_sessions WHERE admin_id = ? OR expires_at <= unixepoch()"
  ).bind(admin.id).run();
  await env.DB.prepare(
    "DELETE FROM login_attempts WHERE username = ? AND ip = ?"
  ).bind(username, ip).run();

  const token = bytesToBase64(crypto.getRandomValues(new Uint8Array(32)));
  const tokenHash = await digest(token);
  await env.DB.prepare(
    "INSERT INTO admin_sessions (token_hash, admin_id, expires_at) VALUES (?, ?, unixepoch() + ?)"
  ).bind(tokenHash, admin.id, SESSION_SECONDS).run();
  return json({ username: admin.username }, 200, {
    "Set-Cookie": cookieHeader(token, SESSION_SECONDS)
  });
}

async function bootstrap(request, env) {
  if (!requireSameOrigin(request)) return fail("Request origin was rejected.", 403);
  if (!env.ADMIN_BOOTSTRAP_TOKEN) return fail("Initial account setup is disabled.", 404);
  const providedToken = request.headers.get("Authorization") || "";
  if (!constantTimeEqual(providedToken, `Bearer ${env.ADMIN_BOOTSTRAP_TOKEN}`)) {
    return fail("Invalid setup token.", 403);
  }
  const existing = await env.DB.prepare("SELECT COUNT(*) AS count FROM admins").first();
  if (existing.count > 0) return fail("The initial admin account has already been created.", 410);

  const body = await request.json().catch(() => null);
  if (!body || !validUsername(body.username) || !validPassword(body.password)) {
    return fail("Username must be 3-32 letters, numbers, dots, underscores or hyphens; password must be 12-128 characters.", 400);
  }
  const passwordHash = await hashPassword(body.password);
  await env.DB.prepare(
    "INSERT INTO admins (id, username, password_hash) VALUES (?, ?, ?)"
  ).bind(randomId(), body.username, passwordHash).run();
  return json({ message: "Initial admin created. Remove ADMIN_BOOTSTRAP_TOKEN from Worker secrets now." }, 201);
}

async function handleAdminAccounts(request, env, admin, path, method) {
  if (!isAccountManager(admin)) return fail("You do not have permission to manage admin accounts.", 403);
  if (method !== "GET" && !requireSameOrigin(request)) return fail("Request origin was rejected.", 403);

  if (method === "GET" && path === "/api/admin/accounts") {
    const { results } = await env.DB.prepare(
      "SELECT id, username, role, active, created_at FROM admins ORDER BY username"
    ).all();
    return json(results);
  }

  if (method === "POST" && path === "/api/admin/accounts") {
    const body = await request.json().catch(() => null);
    if (!body || !validUsername(body.username) || !validPassword(body.password)) {
      return fail("Username must be 3-32 letters, numbers, dots, underscores or hyphens; password must be 12-128 characters.", 400);
    }
    const username = body.username.trim();
    const existing = await env.DB.prepare("SELECT id FROM admins WHERE username = ?").bind(username).first();
    if (existing) return fail("That username already exists.", 409);

    await env.DB.prepare(
      "INSERT INTO admins (id, username, password_hash, role) VALUES (?, ?, ?, 'admin')"
    ).bind(randomId(), username, await hashPassword(body.password)).run();
    return json({ message: "Admin account created." }, 201);
  }

  const statusMatch = path.match(/^\/api\/admin\/accounts\/([^/]+)\/status$/);
  if (statusMatch && method === "PUT") {
    const id = decodeURIComponent(statusMatch[1]);
    const body = await request.json().catch(() => null);
    if (!body || typeof body.active !== "boolean") return fail("Choose whether the account should be active.", 400);
    if (id === admin.id && !body.active) return fail("You cannot deactivate your own account.", 400);
    const target = await env.DB.prepare("SELECT role FROM admins WHERE id = ?").bind(id).first();
    if (!target) return fail("Admin account not found.", 404);
    if (target.role === "superadmin") return fail("The account manager cannot be deactivated here.", 400);
    await env.DB.prepare("UPDATE admins SET active = ? WHERE id = ?").bind(body.active ? 1 : 0, id).run();
    if (!body.active) await env.DB.prepare("DELETE FROM admin_sessions WHERE admin_id = ?").bind(id).run();
    return json({ message: body.active ? "Admin account activated." : "Admin account deactivated." });
  }

  const passwordMatch = path.match(/^\/api\/admin\/accounts\/([^/]+)\/password$/);
  if (passwordMatch && method === "PUT") {
    const id = decodeURIComponent(passwordMatch[1]);
    const body = await request.json().catch(() => null);
    if (!body || !validPassword(body.password)) return fail("Password must be 12-128 characters.", 400);
    const target = await env.DB.prepare("SELECT role FROM admins WHERE id = ?").bind(id).first();
    if (!target) return fail("Admin account not found.", 404);
    if (target.role === "superadmin") return fail("The account manager password cannot be changed here.", 400);
    await env.DB.prepare("UPDATE admins SET password_hash = ? WHERE id = ?").bind(await hashPassword(body.password), id).run();
    await env.DB.prepare("DELETE FROM admin_sessions WHERE admin_id = ?").bind(id).run();
    return json({ message: "Admin password reset." });
  }

  return fail("Not found.", 404);
}

async function saveVehicle(request, env, vehicleId) {
  const body = await request.json().catch(() => null);
  const error = validateVehicle(body);
  if (error) return fail(error, 400);
  const vehicle = normalizeVehicle(body);
  const now = Math.floor(Date.now() / 1000);
  if (vehicleId) {
    const result = await env.DB.prepare(
      `UPDATE vehicles SET brand = ?, title = ?, vehicle_type = ?, description = ?, specs = ?,
       features_json = ?, details_json = ?, status = ?, featured = ?, sort_order = ?, updated_at = ?
       WHERE id = ?`
    ).bind(
      vehicle.brand, vehicle.title, vehicle.vehicle_type, vehicle.description, vehicle.specs,
      JSON.stringify(vehicle.features), JSON.stringify(vehicle.details), vehicle.status,
      vehicle.featured ? 1 : 0, vehicle.sort_order, now, vehicleId
    ).run();
    if (!result.meta.changes) return fail("Vehicle not found.", 404);
    return json({ id: vehicleId });
  }

  const id = randomId();
  await env.DB.prepare(
    `INSERT INTO vehicles
     (id, brand, title, vehicle_type, description, specs, features_json, details_json, status, featured, sort_order, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    id, vehicle.brand, vehicle.title, vehicle.vehicle_type, vehicle.description, vehicle.specs,
    JSON.stringify(vehicle.features), JSON.stringify(vehicle.details), vehicle.status,
    vehicle.featured ? 1 : 0, vehicle.sort_order, now, now
  ).run();
  return json({ id }, 201);
}

async function saveHistoryItem(request, env, historyId) {
  const body = await request.json().catch(() => null);
  const error = validateHistoryItem(body);
  if (error) return fail(error, 400);
  const item = normalizeHistoryItem(body);

  if (historyId) {
    const result = await env.DB.prepare(
      `UPDATE history_items SET customer = ?, vehicle = ?, truck_condition = ?,
       truck_capacity = ?, transmission = ?, engine_capacity = ?, body_length = ?,
       body_type = ? WHERE id = ?`
    ).bind(
      item.customer, item.vehicle, item.truck_condition, item.truck_capacity,
      item.transmission, item.engine_capacity, item.body_length, item.body_type, historyId
    ).run();
    if (!result.meta.changes) return fail("History item not found.", 404);
    return json({ id: historyId });
  }

  const id = randomId();
  await env.DB.prepare(
    `INSERT INTO history_items
     (id, customer, vehicle, truck_condition, truck_capacity, transmission, engine_capacity, body_length, body_type)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    id, item.customer, item.vehicle, item.truck_condition, item.truck_capacity,
    item.transmission, item.engine_capacity, item.body_length, item.body_type
  ).run();
  return json({ id }, 201);
}

async function uploadHistoryPhotos(request, env, historyId) {
  const historyItem = await env.DB.prepare("SELECT id FROM history_items WHERE id = ?")
    .bind(historyId).first();
  if (!historyItem) return fail("History item not found.", 404);
  const form = await request.formData();
  const files = form.getAll("photos").filter(value => value instanceof File);
  if (!files.length || files.length > 12) return fail("Choose between 1 and 12 photos.", 400);

  const existing = await env.DB.prepare(
    "SELECT COUNT(*) AS count FROM history_photos WHERE history_id = ?"
  ).bind(historyId).first();
  if (existing.count + files.length > 30) return fail("A history item can have at most 30 photos.", 400);
  if (files.some(file => !ALLOWED_PHOTO_TYPES.has(file.type) || file.size > MAX_PHOTO_BYTES || file.size === 0)) {
    return fail("Photos must be JPEG, PNG or WebP files under 8 MB each.", 400);
  }

  const uploaded = [];
  try {
    for (const file of files) {
      const requestedPublicId = `history/${historyId}/${randomId()}`;
      const asset = await uploadCloudinaryImage(file, requestedPublicId, env);
      uploaded.push({ ...asset, file });
    }

    await env.DB.batch(uploaded.map((asset, index) => env.DB.prepare(
      `INSERT INTO history_photos (id, history_id, photo_url, cloudinary_public_id, alt_text, sort_order)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).bind(
      randomId(), historyId, asset.secureUrl, asset.publicId,
      asset.file.name.slice(0, 180), existing.count + index
    )));
  } catch (error) {
    const cleanupResults = await Promise.allSettled(
      uploaded.map(asset => deleteCloudinaryImage(asset.publicId, env))
    );
    if (cleanupResults.some(result => result.status === "rejected")) {
      console.error("Failed to clean up Cloudinary history photos after an upload or database write failed.");
    }
    if (error instanceof CloudinaryError) return fail(error.message, error.status);
    throw error;
  }
  return json({ photos: await getHistoryPhotos(env, historyId) }, 201);
}

async function uploadPhotos(request, env, vehicleId) {
  const vehicle = await env.DB.prepare(
    "SELECT id FROM vehicles WHERE id = ? AND status != 'archived'"
  ).bind(vehicleId).first();
  if (!vehicle) return fail("Vehicle not found.", 404);
  const form = await request.formData();
  const files = form.getAll("photos").filter(value => value instanceof File);
  if (!files.length || files.length > 12) return fail("Choose between 1 and 12 photos.", 400);

  const existing = await env.DB.prepare(
    "SELECT COUNT(*) AS count FROM vehicle_photos WHERE vehicle_id = ?"
  ).bind(vehicleId).first();
  if (existing.count + files.length > 30) return fail("A vehicle can have at most 30 photos.", 400);

  const uploaded = [];
  if (files.some(file => !ALLOWED_PHOTO_TYPES.has(file.type) || file.size > MAX_PHOTO_BYTES || file.size === 0)) {
    return fail("Photos must be JPEG, PNG or WebP files under 8 MB each.", 400);
  }

  try {
    for (const file of files) {
      const requestedPublicId = `vehicles/${vehicleId}/${randomId()}`;
      const asset = await uploadCloudinaryImage(file, requestedPublicId, env);
      uploaded.push({ ...asset, file });
    }

    const statements = uploaded.map((asset, index) => env.DB.prepare(
      `INSERT INTO vehicle_photos (id, vehicle_id, legacy_url, cloudinary_public_id, alt_text, sort_order)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).bind(
      randomId(), vehicleId, asset.secureUrl, asset.publicId,
      asset.file.name.slice(0, 180), existing.count + index
    ));
    await env.DB.batch(statements);
  } catch (error) {
    const cleanupResults = await Promise.allSettled(
      uploaded.map(asset => deleteCloudinaryImage(asset.publicId, env))
    );
    if (cleanupResults.some(result => result.status === "rejected")) {
      console.error("Failed to clean up Cloudinary images after an upload or database write failed.");
    }
    if (error instanceof CloudinaryError) return fail(error.message, error.status);
    throw error;
  }
  return json({ photos: await getVehiclePhotos(env, vehicleId) }, 201);
}

async function handleApi(request, env, url) {
  const path = url.pathname;
  const method = request.method;

  if (method === "GET" && path === "/api/vehicles") {
    return json(await getVehicles(env, true));
  }
  if (method === "GET" && path === "/api/history") {
    return json(await getHistoryItems(env));
  }
  if (method === "POST" && path === "/api/admin/bootstrap") return bootstrap(request, env);
  if (method === "POST" && path === "/api/admin/login") return login(request, env);
  if (method === "POST" && path === "/api/admin/logout") {
    if (!requireSameOrigin(request)) return fail("Request origin was rejected.", 403);
    const token = getCookie(request, "admin_session");
    if (token) await env.DB.prepare("DELETE FROM admin_sessions WHERE token_hash = ?").bind(await digest(token)).run();
    return json({ message: "Logged out." }, 200, { "Set-Cookie": cookieHeader("", 0) });
  }
  if (method === "GET" && path === "/api/admin/session") {
    const admin = await requireAdmin(request, env);
    return json(admin
      ? { authenticated: true, username: admin.username, canManageAdmins: isAccountManager(admin) }
      : { authenticated: false });
  }

  const admin = await requireAdmin(request, env);
  if (!admin) return fail("Sign in to continue.", 401);

  if (path === "/api/admin/accounts" || path.startsWith("/api/admin/accounts/")) {
    return handleAdminAccounts(request, env, admin, path, method);
  }

  if (method === "GET" && path === "/api/admin/history") {
    return json(await getHistoryItems(env));
  }
  if (method === "POST" && path === "/api/admin/history") {
    if (!requireSameOrigin(request)) return fail("Request origin was rejected.", 403);
    return saveHistoryItem(request, env, null);
  }
  const historyMatch = path.match(/^\/api\/admin\/history\/([^/]+)$/);
  if (historyMatch && method === "PUT") {
    if (!requireSameOrigin(request)) return fail("Request origin was rejected.", 403);
    return saveHistoryItem(request, env, decodeURIComponent(historyMatch[1]));
  }
  if (historyMatch && method === "DELETE") {
    if (!requireSameOrigin(request)) return fail("Request origin was rejected.", 403);
    const id = decodeURIComponent(historyMatch[1]);
    const { results: photos } = await env.DB.prepare(
      "SELECT cloudinary_public_id FROM history_photos WHERE history_id = ? AND cloudinary_public_id IS NOT NULL"
    ).bind(id).all();
    const result = await env.DB.prepare("DELETE FROM history_items WHERE id = ?").bind(id).run();
    if (!result.meta.changes) return fail("History item not found.", 404);
    const cleanupResults = await Promise.allSettled(
      photos.map(photo => deleteCloudinaryImage(photo.cloudinary_public_id, env))
    );
    const photoCleanupFailed = cleanupResults.some(cleanup => cleanup.status === "rejected");
    if (photoCleanupFailed) {
      console.error("One or more Cloudinary photos could not be deleted after deleting a history item.");
    }
    return json({
      message: photoCleanupFailed
        ? "History item deleted, but one or more Cloudinary photos could not be removed."
        : "History item deleted.",
      photoCleanupFailed
    });
  }
  const historyPhotosMatch = path.match(/^\/api\/admin\/history\/([^/]+)\/photos$/);
  if (historyPhotosMatch && method === "POST") {
    if (!requireSameOrigin(request)) return fail("Request origin was rejected.", 403);
    return uploadHistoryPhotos(request, env, decodeURIComponent(historyPhotosMatch[1]));
  }
  const historyPhotoOrderMatch = path.match(/^\/api\/admin\/history\/([^/]+)\/photos\/order$/);
  if (historyPhotoOrderMatch && method === "PUT") {
    if (!requireSameOrigin(request)) return fail("Request origin was rejected.", 403);
    const historyId = decodeURIComponent(historyPhotoOrderMatch[1]);
    const historyItem = await env.DB.prepare("SELECT id FROM history_items WHERE id = ?").bind(historyId).first();
    if (!historyItem) return fail("History item not found.", 404);
    const body = await request.json().catch(() => null);
    if (!body || !Array.isArray(body.photoIds) || body.photoIds.length > 30 ||
        body.photoIds.some(id => typeof id !== "string") ||
        new Set(body.photoIds).size !== body.photoIds.length) {
      return fail("Invalid photo order.", 400);
    }
    const { results } = await env.DB.prepare(
      "SELECT id FROM history_photos WHERE history_id = ?"
    ).bind(historyId).all();
    const existingIds = new Set(results.map(photo => photo.id));
    if (existingIds.size !== body.photoIds.length || body.photoIds.some(id => !existingIds.has(id))) {
      return fail("Photo order does not match this history item.", 400);
    }
    if (body.photoIds.length) {
      await env.DB.batch(body.photoIds.map((id, index) => env.DB.prepare(
        "UPDATE history_photos SET sort_order = ? WHERE id = ? AND history_id = ?"
      ).bind(index, id, historyId)));
    }
    return json({ photos: await getHistoryPhotos(env, historyId) });
  }
  const historyPhotoMatch = path.match(/^\/api\/admin\/history-photos\/([^/]+)$/);
  if (historyPhotoMatch && method === "DELETE") {
    if (!requireSameOrigin(request)) return fail("Request origin was rejected.", 403);
    const id = decodeURIComponent(historyPhotoMatch[1]);
    const photo = await env.DB.prepare(
      "SELECT cloudinary_public_id FROM history_photos WHERE id = ?"
    ).bind(id).first();
    if (!photo) return fail("Photo not found.", 404);
    if (photo.cloudinary_public_id) {
      try {
        await deleteCloudinaryImage(photo.cloudinary_public_id, env);
      } catch (error) {
        if (error instanceof CloudinaryError) return fail(error.message, error.status);
        throw error;
      }
    }
    await env.DB.prepare("DELETE FROM history_photos WHERE id = ?").bind(id).run();
    return json({ message: "Photo removed." });
  }

  if (method === "GET" && path === "/api/admin/dashboard") {
    const counts = await env.DB.prepare(
      `SELECT COUNT(*) AS total,
       SUM(CASE WHEN status = 'available' THEN 1 ELSE 0 END) AS available,
       SUM(CASE WHEN status = 'sold' THEN 1 ELSE 0 END) AS sold,
       SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END) AS drafts
       FROM vehicles WHERE status != 'archived'`
    ).first();
    return json({
      total: counts.total || 0,
      available: counts.available || 0,
      sold: counts.sold || 0,
      drafts: counts.drafts || 0
    });
  }
  if (method === "GET" && path === "/api/admin/vehicles") return json(await getVehicles(env, false));
  if (method === "POST" && path === "/api/admin/vehicles") {
    if (!requireSameOrigin(request)) return fail("Request origin was rejected.", 403);
    return saveVehicle(request, env, null);
  }

  const vehicleMatch = path.match(/^\/api\/admin\/vehicles\/([^/]+)$/);
  if (vehicleMatch && method === "PUT") {
    if (!requireSameOrigin(request)) return fail("Request origin was rejected.", 403);
    return saveVehicle(request, env, decodeURIComponent(vehicleMatch[1]));
  }
  if (vehicleMatch && method === "DELETE") {
    if (!requireSameOrigin(request)) return fail("Request origin was rejected.", 403);
    const id = decodeURIComponent(vehicleMatch[1]);
    const result = await env.DB.prepare(
      "UPDATE vehicles SET status = 'archived', updated_at = unixepoch() WHERE id = ? AND status != 'archived'"
    ).bind(id).run();
    return result.meta.changes ? json({ message: "Vehicle archived." }) : fail("Vehicle not found.", 404);
  }
  const photosMatch = path.match(/^\/api\/admin\/vehicles\/([^/]+)\/photos$/);
  if (photosMatch && method === "POST") {
    if (!requireSameOrigin(request)) return fail("Request origin was rejected.", 403);
    return uploadPhotos(request, env, decodeURIComponent(photosMatch[1]));
  }
  const photoOrderMatch = path.match(/^\/api\/admin\/vehicles\/([^/]+)\/photos\/order$/);
  if (photoOrderMatch && method === "PUT") {
    if (!requireSameOrigin(request)) return fail("Request origin was rejected.", 403);
    const vehicleId = decodeURIComponent(photoOrderMatch[1]);
    const body = await request.json().catch(() => null);
    if (!body || !Array.isArray(body.photoIds) || body.photoIds.length > 30 ||
        body.photoIds.some(id => typeof id !== "string") ||
        new Set(body.photoIds).size !== body.photoIds.length) {
      return fail("Invalid photo order.", 400);
    }
    const { results } = await env.DB.prepare(
      "SELECT id FROM vehicle_photos WHERE vehicle_id = ?"
    ).bind(vehicleId).all();
    const existingIds = new Set(results.map(photo => photo.id));
    if (existingIds.size !== body.photoIds.length || body.photoIds.some(id => !existingIds.has(id))) {
      return fail("Photo order does not match this vehicle.", 400);
    }
    if (body.photoIds.length) {
      await env.DB.batch(body.photoIds.map((id, index) => env.DB.prepare(
        "UPDATE vehicle_photos SET sort_order = ? WHERE id = ? AND vehicle_id = ?"
      ).bind(index, id, vehicleId)));
    }
    return json({ photos: await getVehiclePhotos(env, vehicleId) });
  }
  const photoMatch = path.match(/^\/api\/admin\/photos\/([^/]+)$/);
  if (photoMatch && method === "DELETE") {
    if (!requireSameOrigin(request)) return fail("Request origin was rejected.", 403);
    const id = decodeURIComponent(photoMatch[1]);
    const photo = await env.DB.prepare("SELECT cloudinary_public_id FROM vehicle_photos WHERE id = ?").bind(id).first();
    if (!photo) return fail("Photo not found.", 404);
    if (photo.cloudinary_public_id) {
      try {
        await deleteCloudinaryImage(photo.cloudinary_public_id, env);
      } catch (error) {
        if (error instanceof CloudinaryError) return fail(error.message, error.status);
        throw error;
      }
    }
    await env.DB.prepare("DELETE FROM vehicle_photos WHERE id = ?").bind(id).run();
    return json({ message: "Photo removed." });
  }
  return fail("Not found.", 404);
}

async function serveAdminPage(request, env, url, protectedPage) {
  if (protectedPage && !(await getAdmin(request, env))) {
    return Response.redirect(new URL("/admin/login", url), 302);
  }
  if (!protectedPage && await getAdmin(request, env)) {
    return Response.redirect(new URL("/admin", url), 302);
  }
  const assetUrl = new URL("/admin.html", url);
  return env.ASSETS.fetch(new Request(assetUrl, request));
}

async function serveAdminAccountsPage(request, env, url) {
  const admin = await getAdmin(request, env);
  if (!admin) return Response.redirect(new URL("/admin/login", url), 302);
  if (!isAccountManager(admin)) return Response.redirect(new URL("/admin", url), 302);
  return env.ASSETS.fetch(new Request(new URL("/admin-accounts.html", url), request));
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname.startsWith("/api/")) return await handleApi(request, env, url);
      if (url.pathname === "/admin" || url.pathname === "/admin/") {
        if (request.method !== "GET") return fail("Method not allowed.", 405);
        return serveAdminPage(request, env, url, true);
      }
      if (url.pathname === "/admin/login") {
        if (request.method !== "GET") return fail("Method not allowed.", 405);
        return serveAdminPage(request, env, url, false);
      }
      if (url.pathname === "/admin/accounts") {
        if (request.method !== "GET") return fail("Method not allowed.", 405);
        return serveAdminAccountsPage(request, env, url);
      }
      if (url.pathname === "/admin-accounts.html") {
        return Response.redirect(new URL("/admin/accounts", url), 302);
      }
      if (url.pathname === "/admin.html") return Response.redirect(new URL("/admin", url), 302);
      if (url.pathname === "/") {
        return env.ASSETS.fetch(new Request(new URL("/index.html", url), request));
      }
      return env.ASSETS.fetch(request);
    } catch (error) {
      console.error("Worker request failed:", error);
      return fail("The request could not be completed. Please try again later.", 500);
    }
  }
};
