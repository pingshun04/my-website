import assert from "node:assert/strict";
import { test } from "node:test";
import worker from "../worker/index.js";

function createDb(initialItems = []) {
  const items = [...initialItems];
  const photos = [];
  const admin = { id: "admin-1", username: "test-admin", role: "admin" };

  return {
    items,
    photos,
    prepare(sql) {
      let values = [];
      const statement = {
        bind(...parameters) {
          values = parameters;
          return statement;
        },
        async all() {
          if (sql.includes("FROM history_items")) return { results: [...items] };
          if (sql.includes("FROM history_photos")) {
            return {
              results: photos
                .filter(photo => photo.history_id === values[0])
                .sort((left, right) => left.sort_order - right.sort_order)
            };
          }
          throw new Error(`Unexpected query: ${sql}`);
        },
        async first() {
          if (sql.includes("FROM admin_sessions")) return admin;
          if (sql.includes("SELECT id FROM history_items")) {
            return items.find(item => item.id === values[0]) || null;
          }
          if (sql.includes("COUNT(*) AS count FROM history_photos")) {
            return { count: photos.filter(photo => photo.history_id === values[0]).length };
          }
          if (sql.includes("SELECT cloudinary_public_id FROM history_photos")) {
            return photos.find(photo => photo.id === values[0]) || null;
          }
          return null;
        },
        async run() {
          if (sql.includes("INSERT INTO history_items")) {
            const [id, customer, vehicle, truck_condition, truck_capacity, transmission, engine_capacity, body_length, body_type] = values;
            items.push({ id, customer, vehicle, truck_condition, truck_capacity, transmission, engine_capacity, body_length, body_type });
            return { meta: { changes: 1 } };
          }
          if (sql.includes("UPDATE history_items SET")) {
            const [customer, vehicle, truck_condition, truck_capacity, transmission, engine_capacity, body_length, body_type, id] = values;
            const item = items.find(candidate => candidate.id === id);
            if (!item) return { meta: { changes: 0 } };
            Object.assign(item, { customer, vehicle, truck_condition, truck_capacity, transmission, engine_capacity, body_length, body_type });
            return { meta: { changes: 1 } };
          }
          if (sql.includes("DELETE FROM history_items")) {
            const index = items.findIndex(candidate => candidate.id === values[0]);
            if (index < 0) return { meta: { changes: 0 } };
            items.splice(index, 1);
            for (let photoIndex = photos.length - 1; photoIndex >= 0; photoIndex -= 1) {
              if (photos[photoIndex].history_id === values[0]) photos.splice(photoIndex, 1);
            }
            return { meta: { changes: 1 } };
          }
          if (sql.includes("INSERT INTO history_photos")) {
            const [id, history_id, legacy_url, cloudinary_public_id, alt_text, sort_order] = values;
            photos.push({ id, history_id, legacy_url, cloudinary_public_id, alt_text, sort_order });
            return { meta: { changes: 1 } };
          }
          if (sql.includes("UPDATE history_photos SET sort_order")) {
            const [sort_order, id, history_id] = values;
            const photo = photos.find(candidate => candidate.id === id && candidate.history_id === history_id);
            if (!photo) return { meta: { changes: 0 } };
            photo.sort_order = sort_order;
            return { meta: { changes: 1 } };
          }
          if (sql.includes("DELETE FROM history_photos")) {
            const index = photos.findIndex(photo => photo.id === values[0]);
            if (index < 0) return { meta: { changes: 0 } };
            photos.splice(index, 1);
            return { meta: { changes: 1 } };
          }
          throw new Error(`Unexpected query: ${sql}`);
        }
      };
      return statement;
    },
    async batch(statements) {
      return Promise.all(statements.map(statement => statement.run()));
    }
  };
}

function makeRequest(path, { method = "GET", body, authenticated = false, origin = true } = {}) {
  const headers = {};
  if (authenticated) headers.Cookie = "admin_session=test-session";
  if (origin) headers.Origin = "https://example.test";
  if (body) headers["Content-Type"] = "application/json";
  return new Request(`https://example.test${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });
}

test("History API lets an admin create, edit and delete public history items", async () => {
  const db = createDb();
  const item = {
    customer: "Trip Guard Sdn Bhd",
    vehicle: "Isuzu FRR90",
    truck_condition: "Used",
    truck_capacity: "1 Ton",
    transmission: "Manual",
    engine_capacity: "5.2L",
    body_length: "21.5 Feet",
    body_type: "Steel Cargo & Steel Pagar"
  };

  const createResponse = await worker.fetch(
    makeRequest("/api/admin/history", { method: "POST", body: item, authenticated: true }),
    { DB: db }
  );
  assert.equal(createResponse.status, 201);
  const created = await createResponse.json();
  assert.equal(db.items[0].customer, item.customer);
  assert.equal(db.items[0].transmission, item.transmission);
  assert.equal(db.items[0].engine_capacity, item.engine_capacity);

  const updateResponse = await worker.fetch(
    makeRequest(`/api/admin/history/${created.id}`, {
      method: "PUT",
      body: { ...item, customer: "Updated Customer", transmission: "Automatic", engine_capacity: "4.0L" },
      authenticated: true
    }),
    { DB: db }
  );
  assert.equal(updateResponse.status, 200);

  const publicResponse = await worker.fetch(makeRequest("/api/history"), { DB: db });
  assert.equal(publicResponse.status, 200);
  const [publicItem] = await publicResponse.json();
  assert.equal(publicItem.customer, "Updated Customer");
  assert.equal(publicItem.transmission, "Automatic");
  assert.equal(publicItem.engine_capacity, "4.0L");

  const deleteResponse = await worker.fetch(
    makeRequest(`/api/admin/history/${created.id}`, {
      method: "DELETE",
      authenticated: true
    }),
    { DB: db }
  );
  assert.equal(deleteResponse.status, 200);
  assert.equal(db.items.length, 0);
});

test("History writes require an authenticated admin and same-origin request", async () => {
  const db = createDb();
  const anonymousResponse = await worker.fetch(
    makeRequest("/api/admin/history", { method: "POST", body: { customer: "A", vehicle: "B" } }),
    { DB: db }
  );
  assert.equal(anonymousResponse.status, 401);

  const crossOriginResponse = await worker.fetch(
    makeRequest("/api/admin/history", {
      method: "POST",
      body: { customer: "A", vehicle: "B" },
      authenticated: true,
      origin: false
    }),
    { DB: db }
  );
  assert.equal(crossOriginResponse.status, 403);
  assert.equal(db.items.length, 0);
});

test("History photos upload to Cloudinary and appear in the public history response", async () => {
  const db = createDb([{
    id: "history-one",
    customer: "Customer",
    vehicle: "Truck",
    truck_condition: "",
    truck_capacity: "",
    transmission: "",
    engine_capacity: "",
    body_length: "",
    body_type: ""
  }]);
  const form = new FormData();
  form.append("photos", new File([new Uint8Array([255, 216, 255])], "truck.jpg", { type: "image/jpeg" }));
  form.append("photos", new File([new Uint8Array([137, 80, 78, 71])], "truck-side.png", { type: "image/png" }));
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    const isUpload = String(url).endsWith("/image/upload");
    const publicId = options.body.get("public_id");
    return new Response(JSON.stringify(isUpload
      ? { public_id: publicId, secure_url: `https://images.example.test/${publicId}.jpg` }
      : { result: "ok" }), { status: 200 });
  };
  try {
    const uploadResponse = await worker.fetch(new Request("https://example.test/api/admin/history/history-one/photos", {
      method: "POST",
      headers: { Cookie: "admin_session=test-session", Origin: "https://example.test" },
      body: form
    }), {
      DB: db,
      CLOUDINARY_CLOUD_NAME: "test-cloud",
      CLOUDINARY_API_KEY: "test-key",
      CLOUDINARY_API_SECRET: "test-secret"
    });
    assert.equal(uploadResponse.status, 201);
    const uploaded = await uploadResponse.json();
    assert.equal(uploaded.photos.length, 2);

    const reorderResponse = await worker.fetch(
      makeRequest("/api/admin/history/history-one/photos/order", {
        method: "PUT",
        body: { photoIds: [uploaded.photos[1].id, uploaded.photos[0].id] },
        authenticated: true
      }),
      { DB: db }
    );
    assert.equal(reorderResponse.status, 200);

    const publicResponse = await worker.fetch(makeRequest("/api/history"), { DB: db });
    const publicItems = await publicResponse.json();
    assert.equal(publicItems[0].photos[0].id, uploaded.photos[1].id);

    const removeResponse = await worker.fetch(
      makeRequest(`/api/admin/history-photos/${uploaded.photos[1].id}`, {
        method: "DELETE",
        authenticated: true
      }),
      {
        DB: db,
        CLOUDINARY_CLOUD_NAME: "test-cloud",
        CLOUDINARY_API_KEY: "test-key",
        CLOUDINARY_API_SECRET: "test-secret"
      }
    );
    assert.equal(removeResponse.status, 200);
    const refreshedResponse = await worker.fetch(makeRequest("/api/history"), { DB: db });
    assert.equal((await refreshedResponse.json())[0].photos.length, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
