const loginView = document.getElementById("loginView");
const dashboardView = document.getElementById("dashboardView");
const loginForm = document.getElementById("loginForm");
const loginMessage = document.getElementById("loginMessage");
const dashboardMessage = document.getElementById("dashboardMessage");
const vehicleDialog = document.getElementById("vehicleDialog");
const vehicleForm = document.getElementById("vehicleForm");
const editorMessage = document.getElementById("editorMessage");
const photoList = document.getElementById("photoList");
const photoInput = document.getElementById("photoInput");
const historyDialog = document.getElementById("historyDialog");
const historyForm = document.getElementById("historyForm");
const historyEditorMessage = document.getElementById("historyEditorMessage");
const historyPhotoList = document.getElementById("historyPhotoList");
const historyPhotoInput = document.getElementById("historyPhotoInput");
let currentPhotos = [];
let currentVehicleId = "";
let pendingPhotos = [];
let currentHistoryId = "";
let currentHistoryPhotos = [];
let pendingHistoryPhotos = [];
const pendingHistoryPhotoUrls = new Map();

async function request(path, options = {}) {
  const headers = new Headers(options.headers || {});
  const isForm = options.body instanceof FormData;
  if (options.body && !isForm && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const response = await fetch(path, {
    ...options,
    headers,
    credentials: "same-origin"
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(result.error || "The request failed.");
    error.status = response.status;
    throw error;
  }
  return result;
}

function showLogin(message = "") {
  dashboardView.hidden = true;
  loginView.hidden = false;
  loginMessage.textContent = message;
}

function showDashboard(username, canManageAdmins = false) {
  loginView.hidden = true;
  dashboardView.hidden = false;
  document.getElementById("adminUsername").textContent = username;
  document.getElementById("adminAccountsLink").hidden = !canManageAdmins;
}

function setDashboardMessage(message, isError = true) {
  dashboardMessage.textContent = message;
  dashboardMessage.classList.toggle("success", !isError);
  dashboardMessage.hidden = !message;
}

async function loadDashboard() {
  const [stats, vehicles, historyItems] = await Promise.all([
    request("/api/admin/dashboard"),
    request("/api/admin/vehicles"),
    request("/api/admin/history")
  ]);
  document.getElementById("totalCount").textContent = stats.total;
  document.getElementById("availableCount").textContent = stats.available;
  document.getElementById("soldCount").textContent = stats.sold;
  document.getElementById("draftCount").textContent = stats.drafts;

  const rows = document.getElementById("vehicleRows");
  rows.replaceChildren();
  document.getElementById("emptyState").hidden = vehicles.length > 0;
  for (const vehicle of vehicles) {
    const row = document.createElement("tr");
    const title = document.createElement("td");
    title.textContent = vehicle.title;
    const brand = document.createElement("td");
    brand.textContent = vehicle.brand;
    const status = document.createElement("td");
    const pill = document.createElement("span");
    pill.className = `status-pill ${vehicle.status}`;
    pill.textContent = vehicle.status;
    status.append(pill);
    const photos = document.createElement("td");
    photos.textContent = vehicle.photos.length;
    const actions = document.createElement("td");
    const actionWrap = document.createElement("div");
    actionWrap.className = "row-actions";
    const edit = document.createElement("button");
    edit.className = "text-button";
    edit.type = "button";
    edit.textContent = "Edit";
    edit.addEventListener("click", () => openEditor(vehicle));
    const remove = document.createElement("button");
    remove.className = "text-button danger";
    remove.type = "button";
    remove.textContent = "Delete";
    remove.addEventListener("click", () => archiveVehicle(vehicle));
    actionWrap.append(edit, remove);
    actions.append(actionWrap);
    row.append(title, brand, status, photos, actions);
    rows.append(row);
  }

  const historyRows = document.getElementById("historyRows");
  historyRows.replaceChildren();
  document.getElementById("historyEmptyState").hidden = historyItems.length > 0;
  for (const item of historyItems) {
    const row = document.createElement("tr");
    const customer = document.createElement("td");
    customer.textContent = item.customer;
    const vehicle = document.createElement("td");
    vehicle.textContent = item.vehicle;
    const actions = document.createElement("td");
    const actionWrap = document.createElement("div");
    actionWrap.className = "row-actions";
    const edit = document.createElement("button");
    edit.className = "text-button";
    edit.type = "button";
    edit.textContent = "Edit";
    edit.addEventListener("click", () => openHistoryEditor(item));
    const remove = document.createElement("button");
    remove.className = "text-button danger";
    remove.type = "button";
    remove.textContent = "Delete";
    remove.addEventListener("click", () => deleteHistoryItem(item));
    actionWrap.append(edit, remove);
    actions.append(actionWrap);
    row.append(customer, vehicle, actions);
    historyRows.append(row);
  }
}

async function refreshDashboard() {
  setDashboardMessage("");
  try {
    await loadDashboard();
  } catch (error) {
    if (error.status === 401) {
      showLogin("Your session expired. Please sign in again.");
      return;
    }
    setDashboardMessage(error.message);
  }
}

function resetForm() {
  vehicleForm.reset();
  vehicleForm.elements.id.value = "";
  vehicleForm.elements.status.value = "available";
  vehicleForm.elements.sort_order.value = "0";
  currentVehicleId = "";
  currentPhotos = [];
  pendingPhotos = [];
  photoInput.value = "";
  photoList.replaceChildren();
  editorMessage.textContent = "";
  document.getElementById("editorTitle").textContent = "Add vehicle";
}

async function savePhotoOrder() {
  const result = await request(`/api/admin/vehicles/${encodeURIComponent(currentVehicleId)}/photos/order`, {
    method: "PUT",
    body: JSON.stringify({ photoIds: currentPhotos.map(photo => photo.id) })
  });
  currentPhotos = result.photos;
  drawPhotos();
}

async function movePhoto(index, nextIndex) {
  [currentPhotos[index], currentPhotos[nextIndex]] = [currentPhotos[nextIndex], currentPhotos[index]];
  try {
    await savePhotoOrder();
    editorMessage.textContent = "";
  } catch (error) {
    [currentPhotos[index], currentPhotos[nextIndex]] = [currentPhotos[nextIndex], currentPhotos[index]];
    drawPhotos();
    editorMessage.textContent = error.message;
  }
}

function drawPhotos() {
  photoList.replaceChildren();
  currentPhotos.forEach((photo, index) => {
    const item = document.createElement("div");
    item.className = "photo-item";
    const image = document.createElement("img");
    image.src = photo.src;
    image.alt = photo.alt || "";
    const controls = document.createElement("div");
    controls.className = "photo-controls";
    const moveUp = document.createElement("button");
    moveUp.type = "button";
    moveUp.disabled = index === 0;
    moveUp.setAttribute("aria-label", "Move photo earlier");
    moveUp.textContent = "↑";
    moveUp.addEventListener("click", () => movePhoto(index - 1, index));
    const moveDown = document.createElement("button");
    moveDown.type = "button";
    moveDown.disabled = index === currentPhotos.length - 1;
    moveDown.setAttribute("aria-label", "Move photo later");
    moveDown.textContent = "↓";
    moveDown.addEventListener("click", () => movePhoto(index, index + 1));
    const remove = document.createElement("button");
    remove.type = "button";
    remove.setAttribute("aria-label", "Remove photo");
    remove.textContent = "×";
    remove.addEventListener("click", async () => {
      try {
        await request(`/api/admin/photos/${encodeURIComponent(photo.id)}`, { method: "DELETE" });
        currentPhotos = currentPhotos.filter(candidate => candidate.id !== photo.id);
        drawPhotos();
      } catch (error) {
        editorMessage.textContent = error.message;
      }
    });
    controls.append(moveUp, moveDown, remove);
    item.append(image, controls);
    photoList.append(item);
  });
  for (const file of pendingPhotos) {
    const item = document.createElement("div");
    item.className = "photo-item";
    const image = document.createElement("img");
    image.src = URL.createObjectURL(file);
    image.alt = file.name;
    item.append(image);
    photoList.append(item);
  }
}

function openEditor(vehicle = null) {
  resetForm();
  if (vehicle) {
    currentVehicleId = vehicle.id;
    vehicleForm.elements.id.value = vehicle.id;
    vehicleForm.elements.brand.value = vehicle.brand;
    vehicleForm.elements.title.value = vehicle.title;
    vehicleForm.elements.vehicle_type.value = vehicle.vehicle_type;
    vehicleForm.elements.description.value = vehicle.description;
    vehicleForm.elements.specs.value = vehicle.specs;
    vehicleForm.elements.features.value = vehicle.features.join("\n");
    vehicleForm.elements.details.value = vehicle.details.join("\n");
    vehicleForm.elements.status.value = vehicle.status;
    vehicleForm.elements.featured.checked = vehicle.featured;
    vehicleForm.elements.sort_order.value = vehicle.sort_order;
    currentPhotos = vehicle.photos;
    document.getElementById("editorTitle").textContent = "Edit vehicle";
  }
  drawPhotos();
  vehicleDialog.showModal();
}

async function archiveVehicle(vehicle) {
  if (!window.confirm(`Delete "${vehicle.title}" from the website? It will be archived and can be restored by editing it later.`)) return;
  try {
    await request(`/api/admin/vehicles/${encodeURIComponent(vehicle.id)}`, { method: "DELETE" });
    setDashboardMessage("Vehicle archived.", false);
    await loadDashboard();
  } catch (error) {
    setDashboardMessage(error.message);
  }
}

function clearPendingHistoryPhotos() {
  for (const url of pendingHistoryPhotoUrls.values()) URL.revokeObjectURL(url);
  pendingHistoryPhotoUrls.clear();
  pendingHistoryPhotos = [];
  historyPhotoInput.value = "";
}

function drawHistoryPhotos() {
  historyPhotoList.replaceChildren();
  currentHistoryPhotos.forEach((photo, index) => {
    const item = document.createElement("div");
    item.className = "photo-item";
    const image = document.createElement("img");
    image.src = photo.src;
    image.alt = photo.alt || "";
    const controls = document.createElement("div");
    controls.className = "photo-controls";
    const moveUp = document.createElement("button");
    moveUp.type = "button";
    moveUp.disabled = index === 0;
    moveUp.setAttribute("aria-label", "Move history photo earlier");
    moveUp.textContent = "↑";
    moveUp.addEventListener("click", () => moveHistoryPhoto(index, index - 1));
    const moveDown = document.createElement("button");
    moveDown.type = "button";
    moveDown.disabled = index === currentHistoryPhotos.length - 1;
    moveDown.setAttribute("aria-label", "Move history photo later");
    moveDown.textContent = "↓";
    moveDown.addEventListener("click", () => moveHistoryPhoto(index, index + 1));
    const remove = document.createElement("button");
    remove.type = "button";
    remove.setAttribute("aria-label", "Remove history photo");
    remove.textContent = "×";
    remove.addEventListener("click", async () => {
      try {
        await request(`/api/admin/history-photos/${encodeURIComponent(photo.id)}`, { method: "DELETE" });
        currentHistoryPhotos = currentHistoryPhotos.filter(candidate => candidate.id !== photo.id);
        drawHistoryPhotos();
      } catch (error) {
        historyEditorMessage.textContent = error.message;
      }
    });
    controls.append(moveUp, moveDown, remove);
    item.append(image, controls);
    historyPhotoList.append(item);
  });
  for (const file of pendingHistoryPhotos) {
    const item = document.createElement("div");
    item.className = "photo-item";
    const image = document.createElement("img");
    image.src = pendingHistoryPhotoUrls.get(file);
    image.alt = file.name;
    item.append(image);
    historyPhotoList.append(item);
  }
}

async function moveHistoryPhoto(index, nextIndex) {
  [currentHistoryPhotos[index], currentHistoryPhotos[nextIndex]] =
    [currentHistoryPhotos[nextIndex], currentHistoryPhotos[index]];
  try {
    const result = await request(`/api/admin/history/${encodeURIComponent(currentHistoryId)}/photos/order`, {
      method: "PUT",
      body: JSON.stringify({ photoIds: currentHistoryPhotos.map(photo => photo.id) })
    });
    currentHistoryPhotos = result.photos;
    drawHistoryPhotos();
    historyEditorMessage.textContent = "";
  } catch (error) {
    [currentHistoryPhotos[index], currentHistoryPhotos[nextIndex]] =
      [currentHistoryPhotos[nextIndex], currentHistoryPhotos[index]];
    drawHistoryPhotos();
    historyEditorMessage.textContent = error.message;
  }
}

function openHistoryEditor(item = null) {
  clearPendingHistoryPhotos();
  historyForm.reset();
  currentHistoryId = "";
  currentHistoryPhotos = [];
  historyForm.elements.id.value = "";
  historyEditorMessage.textContent = "";
  document.getElementById("historyEditorTitle").textContent = "Add history";
  if (item) {
    currentHistoryId = item.id;
    historyForm.elements.id.value = item.id;
    historyForm.elements.customer.value = item.customer;
    historyForm.elements.vehicle.value = item.vehicle;
    historyForm.elements.truck_condition.value = item.truck_condition;
    historyForm.elements.truck_capacity.value = item.truck_capacity;
    historyForm.elements.transmission.value = item.transmission || "";
    historyForm.elements.engine_capacity.value = item.engine_capacity || "";
    historyForm.elements.body_length.value = item.body_length;
    historyForm.elements.body_type.value = item.body_type;
    currentHistoryPhotos = item.photos;
    document.getElementById("historyEditorTitle").textContent = "Edit history";
  }
  drawHistoryPhotos();
  historyDialog.showModal();
}

async function deleteHistoryItem(item) {
  if (!window.confirm(`Permanently delete the history item for "${item.customer}"?`)) return;
  try {
    const result = await request(`/api/admin/history/${encodeURIComponent(item.id)}`, { method: "DELETE" });
    setDashboardMessage(result.message, result.photoCleanupFailed);
    await loadDashboard();
  } catch (error) {
    setDashboardMessage(error.message);
  }
}

loginForm.addEventListener("submit", async event => {
  event.preventDefault();
  loginMessage.textContent = "";
  const data = new FormData(loginForm);
  try {
    const result = await request("/api/admin/login", {
      method: "POST",
      body: JSON.stringify({
        username: data.get("username"),
        password: data.get("password")
      })
    });
    loginForm.reset();
    window.location.assign("/admin");
  } catch (error) {
    loginMessage.textContent = error.message;
  }
});

document.getElementById("logoutButton").addEventListener("click", async () => {
  try {
    await request("/api/admin/logout", { method: "POST" });
  } finally {
    showLogin();
  }
});

document.getElementById("addVehicleButton").addEventListener("click", () => openEditor());
document.getElementById("refreshButton").addEventListener("click", refreshDashboard);
document.getElementById("closeDialogButton").addEventListener("click", () => vehicleDialog.close());
document.getElementById("cancelEditButton").addEventListener("click", () => vehicleDialog.close());
document.getElementById("addHistoryButton").addEventListener("click", () => openHistoryEditor());
document.getElementById("closeHistoryDialogButton").addEventListener("click", () => historyDialog.close());
document.getElementById("cancelHistoryEditButton").addEventListener("click", () => historyDialog.close());
historyPhotoInput.addEventListener("change", () => {
  for (const file of Array.from(historyPhotoInput.files || [])) {
    pendingHistoryPhotos.push(file);
    pendingHistoryPhotoUrls.set(file, URL.createObjectURL(file));
  }
  historyPhotoInput.value = "";
  drawHistoryPhotos();
});
historyDialog.addEventListener("close", clearPendingHistoryPhotos);
photoInput.addEventListener("change", () => {
  pendingPhotos = [...pendingPhotos, ...Array.from(photoInput.files || [])];
  photoInput.value = "";
  drawPhotos();
});

vehicleForm.addEventListener("submit", async event => {
  event.preventDefault();
  editorMessage.textContent = "";
  const form = new FormData(vehicleForm);
  const payload = {
    brand: form.get("brand"),
    title: form.get("title"),
    vehicle_type: form.get("vehicle_type"),
    description: form.get("description"),
    specs: form.get("specs"),
    features: String(form.get("features") || "").split("\n").map(value => value.trim()).filter(Boolean),
    details: String(form.get("details") || "").split("\n").map(value => value.trim()).filter(Boolean),
    status: form.get("status"),
    featured: vehicleForm.elements.featured.checked,
    sort_order: Number(form.get("sort_order"))
  };
  const saveButton = document.getElementById("saveVehicleButton");
  saveButton.disabled = true;
  saveButton.textContent = "Saving…";
  try {
    const id = currentVehicleId;
    const saved = await request(
      id ? `/api/admin/vehicles/${encodeURIComponent(id)}` : "/api/admin/vehicles",
      { method: id ? "PUT" : "POST", body: JSON.stringify(payload) }
    );
    const vehicleId = id || saved.id;
    currentVehicleId = vehicleId;
    vehicleForm.elements.id.value = vehicleId;
    if (pendingPhotos.length) {
      const upload = new FormData();
      for (const file of pendingPhotos) upload.append("photos", file);
      await request(`/api/admin/vehicles/${encodeURIComponent(vehicleId)}/photos`, {
        method: "POST",
        body: upload
      });
    }
    vehicleDialog.close();
    setDashboardMessage("Vehicle saved.", false);
    await loadDashboard();
  } catch (error) {
    editorMessage.textContent = error.message;
  } finally {
    saveButton.disabled = false;
    saveButton.textContent = "Save vehicle";
  }
});

historyForm.addEventListener("submit", async event => {
  event.preventDefault();
  historyEditorMessage.textContent = "";
  const form = new FormData(historyForm);
  const payload = {
    customer: form.get("customer"),
    vehicle: form.get("vehicle"),
    truck_condition: form.get("truck_condition"),
    truck_capacity: form.get("truck_capacity"),
    transmission: form.get("transmission"),
    engine_capacity: form.get("engine_capacity"),
    body_length: form.get("body_length"),
    body_type: form.get("body_type")
  };
  const saveButton = document.getElementById("saveHistoryButton");
  saveButton.disabled = true;
  saveButton.textContent = "Saving…";
  try {
    const saved = await request(
      currentHistoryId
        ? `/api/admin/history/${encodeURIComponent(currentHistoryId)}`
        : "/api/admin/history",
      { method: currentHistoryId ? "PUT" : "POST", body: JSON.stringify(payload) }
    );
    currentHistoryId = currentHistoryId || saved.id;
    historyForm.elements.id.value = currentHistoryId;
    if (pendingHistoryPhotos.length) {
      const upload = new FormData();
      for (const file of pendingHistoryPhotos) upload.append("photos", file);
      const uploaded = await request(`/api/admin/history/${encodeURIComponent(currentHistoryId)}/photos`, {
        method: "POST",
        body: upload
      });
      currentHistoryPhotos = uploaded.photos;
      clearPendingHistoryPhotos();
      drawHistoryPhotos();
    }
    historyDialog.close();
    setDashboardMessage("History item saved.", false);
    await loadDashboard();
  } catch (error) {
    historyEditorMessage.textContent = error.message;
  } finally {
    saveButton.disabled = false;
    saveButton.textContent = "Save history";
  }
});

async function start() {
  try {
    const result = await request("/api/admin/session");
    if (!result.authenticated) {
      showLogin();
      return;
    }
    showDashboard(result.username, result.canManageAdmins);
    await refreshDashboard();
  } catch (error) {
    showLogin(error.status === 401 ? "" : error.message);
  }
}

start();
