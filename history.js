const menuToggle = document.getElementById("menuToggle");
const mainNav = document.getElementById("mainNav");

menuToggle.addEventListener("click", () => {
  const isOpen = mainNav.classList.toggle("open");
  menuToggle.setAttribute("aria-expanded", String(isOpen));
});

mainNav.querySelectorAll("a").forEach(link => link.addEventListener("click", () => {
  mainNav.classList.remove("open");
  menuToggle.setAttribute("aria-expanded", "false");
}));

document.getElementById("historyYear").textContent = new Date().getFullYear();

const historyItems = document.getElementById("historyItems");
const historyPhotoViewer = document.getElementById("historyPhotoViewer");
const historyViewerImage = document.getElementById("historyViewerImage");
let historyNavigation = document.getElementById("historyNavigation");
if (!historyNavigation) {
  historyNavigation = document.createElement("nav");
  historyNavigation.className = "history-navigation";
  historyNavigation.id = "historyNavigation";
  historyNavigation.setAttribute("aria-label", "Delivered truck navigation");

  const previous = document.createElement("button");
  previous.className = "history-nav-button";
  previous.id = "historyPrevious";
  previous.type = "button";
  previous.setAttribute("aria-label", "Previous delivered truck");
  previous.textContent = "←";

  const position = document.createElement("span");
  position.className = "history-position";
  position.id = "historyPosition";
  position.setAttribute("aria-live", "polite");

  const next = document.createElement("button");
  next.className = "history-nav-button";
  next.id = "historyNext";
  next.type = "button";
  next.setAttribute("aria-label", "Next delivered truck");
  next.textContent = "→";

  historyNavigation.append(previous, position, next);
  historyItems.after(historyNavigation);
}
const historyPrevious = document.getElementById("historyPrevious");
const historyNext = document.getElementById("historyNext");
const historyPosition = document.getElementById("historyPosition");
let deliveredTrucks = [];
let currentHistoryIndex = 0;

function addHistoryField(list, label, value) {
  if (!value) return;
  const field = document.createElement("div");
  const term = document.createElement("dt");
  term.textContent = label;
  const definition = document.createElement("dd");
  definition.textContent = value;
  field.append(term, definition);
  list.append(field);
}

function createHistoryCard(item) {
  const entry = document.createElement("article");
  entry.className = "history-entry";
  const copy = document.createElement("div");
  copy.className = "history-copy";
  const card = document.createElement("div");
  card.className = "history-delivery-card";

  const status = document.createElement("p");
  status.className = "history-delivery-status";
  const check = document.createElement("span");
  check.setAttribute("aria-hidden", "true");
  check.textContent = "✓";
  status.append(check, document.createTextNode(" Successfully Delivered"));

  const kicker = document.createElement("p");
  kicker.className = "history-delivery-kicker";
  kicker.textContent = "THANK YOU FOR YOUR SUPPORT";

  const customer = document.createElement("h2");
  customer.className = "history-delivery-customer";
  customer.textContent = item.customer;

  const details = document.createElement("div");
  details.className = "history-delivery-details";
  const vehicle = document.createElement("h3");
  vehicle.className = "history-delivery-vehicle";
  vehicle.textContent = item.vehicle;
  const list = document.createElement("dl");
  addHistoryField(list, "Truck Condition", item.truck_condition);
  addHistoryField(list, "Truck Capacity", item.truck_capacity);
  addHistoryField(list, "Transmission", item.transmission);
  addHistoryField(list, "Engine Capacity", item.engine_capacity);
  addHistoryField(list, "Body Length", item.body_length);
  addHistoryField(list, "Body Type", item.body_type);
  details.append(vehicle, list);
  card.append(status, kicker, customer, details);
  copy.append(card);

  const figure = document.createElement("figure");
  figure.className = "history-photo";
  const gallery = document.createElement("div");
  gallery.className = `history-photo-grid${item.photos.length === 1 ? " single" : ""}`;
  if (item.photos.length === 0) {
    const empty = document.createElement("p");
    empty.className = "history-photo-empty";
    empty.textContent = "Photos for this milestone will be added soon.";
    gallery.append(empty);
  }
  for (const [index, photo] of item.photos.entries()) {
    const button = document.createElement("button");
    button.className = "history-photo-open";
    button.type = "button";
    button.setAttribute("aria-label", `View full-size photo ${index + 1} for ${item.customer}`);
    const image = document.createElement("img");
    image.src = photo.src;
    image.alt = photo.alt || `${item.vehicle} delivery photo ${index + 1}`;
    if (index === 0) image.fetchPriority = "high";
    const hint = document.createElement("span");
    hint.textContent = "View full photo";
    button.append(image, hint);
    gallery.append(button);
  }
  const caption = document.createElement("figcaption");
  caption.textContent = `${item.customer} · A MOMENT IN OUR JOURNEY`;
  figure.append(gallery, caption);
  entry.append(copy, figure);
  return entry;
}

function renderCurrentHistoryItem() {
  const item = deliveredTrucks[currentHistoryIndex];
  if (!item) return;
  historyItems.replaceChildren(createHistoryCard(item));
  historyNavigation.hidden = deliveredTrucks.length <= 1;
  historyPrevious.disabled = currentHistoryIndex === 0;
  historyNext.disabled = currentHistoryIndex === deliveredTrucks.length - 1;
  historyPosition.textContent = `${currentHistoryIndex + 1} / ${deliveredTrucks.length}`;
}

async function loadHistoryItems() {
  try {
    const response = await fetch("/api/history", { credentials: "same-origin" });
    const result = await response.json().catch(() => null);
    if (!response.ok) throw new Error(result?.error || "Could not load history.");
    if (!Array.isArray(result)) throw new Error("History response was invalid.");
    historyItems.replaceChildren();
    if (result.length === 0) {
      const empty = document.createElement("p");
      empty.className = "history-load-message";
      empty.textContent = "No history moments are available yet.";
      historyItems.append(empty);
      return;
    }
    deliveredTrucks = result;
    currentHistoryIndex = 0;
    renderCurrentHistoryItem();
  } catch (error) {
    const message = document.createElement("p");
    message.className = "history-load-message";
    message.setAttribute("role", "alert");
    message.textContent = error.message;
    historyItems.replaceChildren(message);
  }
}

loadHistoryItems();

historyPrevious.addEventListener("click", () => {
  if (currentHistoryIndex === 0) return;
  currentHistoryIndex -= 1;
  renderCurrentHistoryItem();
});
historyNext.addEventListener("click", () => {
  if (currentHistoryIndex >= deliveredTrucks.length - 1) return;
  currentHistoryIndex += 1;
  renderCurrentHistoryItem();
});

historyItems.addEventListener("click", event => {
  const button = event.target.closest(".history-photo-open");
  if (!button) return;
  const image = button.querySelector("img");
  historyViewerImage.src = image.src;
  historyViewerImage.alt = `Full-size photo: ${image.alt}`;
  historyPhotoViewer.showModal();
});
document.getElementById("historyPhotoClose").addEventListener("click", () => historyPhotoViewer.close());
historyPhotoViewer.addEventListener("click", event => {
  if (event.target === historyPhotoViewer) historyPhotoViewer.close();
});
