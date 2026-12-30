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

document.getElementById("year").textContent = new Date().getFullYear();

const lorryBrands = document.getElementById("lorryBrands");
const lorryBrandButtons = Array.from(document.querySelectorAll("[data-brand-target]"));

lorryBrandButtons.forEach(button => button.addEventListener("click", () => {
  const panel = document.getElementById(button.getAttribute("aria-controls"));
  lorryBrands.hidden = true;
  panel.hidden = false;
  button.setAttribute("aria-expanded", "true");
  panel.querySelector("h3").focus();
}));

document.querySelectorAll("[data-brand-back]").forEach(button => button.addEventListener("click", () => {
  const brandButton = document.querySelector(`[data-brand-target="${button.dataset.brandBack}"]`);
  document.getElementById(brandButton.getAttribute("aria-controls")).hidden = true;
  brandButton.setAttribute("aria-expanded", "false");
  lorryBrands.hidden = false;
  brandButton.focus();
}));

const aboutSlider = document.getElementById("aboutSlider");
const aboutDots = Array.from(document.querySelectorAll(".about-dot"));
const aboutSlides = aboutDots.map(dot => document.getElementById(dot.getAttribute("aria-controls")));
const aboutPageButtons = Array.from(document.querySelectorAll(".about-slide-click"));

function setActiveAboutPage(index) {
  aboutDots.forEach((dot, tabIndex) => {
    const isActive = tabIndex === index;
    dot.classList.toggle("is-active", isActive);
    dot.setAttribute("aria-selected", String(isActive));
    dot.tabIndex = isActive ? 0 : -1;
    aboutSlides[tabIndex].setAttribute("aria-hidden", String(!isActive));
    aboutPageButtons[tabIndex].tabIndex = isActive ? 0 : -1;
  });
}

function showAboutPage(index) {
  aboutSlides[index].scrollIntoView({
    block: "nearest",
    inline: "start",
    behavior: "smooth"
  });
}

aboutDots.forEach((dot, index) => {
  dot.addEventListener("click", () => showAboutPage(index));

  dot.addEventListener("keydown", event => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") {
      return;
    }

    event.preventDefault();
    const nextIndex = (index + (event.key === "ArrowRight" ? 1 : -1) + aboutDots.length) % aboutDots.length;
    aboutDots[nextIndex].focus();
    showAboutPage(nextIndex);
  });
});

aboutPageButtons.forEach((button, index) => {
  button.addEventListener("click", () => {
    showAboutPage((index + 1) % aboutSlides.length);
  });
});

aboutSlider.addEventListener("scroll", () => {
  const activeIndex = Math.round(aboutSlider.scrollLeft / aboutSlider.clientWidth);
  setActiveAboutPage(Math.min(activeIndex, aboutDots.length - 1));
});

const photoViewer = document.getElementById("photoViewer");
const photoViewerImage = document.getElementById("photoViewerImage");
const photoViewerImageButton = document.getElementById("photoViewerImageButton");
const photoViewerCount = document.getElementById("photoViewerCount");
let photoGalleries = new Map();
let currentGalleryPhotos = [];
let currentGalleryOpener;
let currentPhotoIndex = 0;

function refreshPhotoGalleries() {
  photoGalleries = new Map(Array.from(document.querySelectorAll("[data-gallery-photos]"), gallery => [
    gallery.dataset.galleryPhotos,
    Array.from(gallery.querySelectorAll("li"), photo => ({
      src: photo.dataset.src,
      alt: photo.dataset.alt
    }))
  ]));
}

function showPhoto(index) {
  currentPhotoIndex = (index + currentGalleryPhotos.length) % currentGalleryPhotos.length;
  const photo = currentGalleryPhotos[currentPhotoIndex];
  photoViewerImage.src = photo.src;
  photoViewerImage.alt = photo.alt;
  photoViewerCount.textContent = `${currentPhotoIndex + 1} / ${currentGalleryPhotos.length}`;
}

document.addEventListener("click", event => {
  const button = event.target.closest("[data-gallery-target]");
  if (!button) return;
  const photos = photoGalleries.get(button.dataset.galleryTarget);
  if (!photos || photos.length === 0) {
    throw new Error(`No photos found for gallery "${button.dataset.galleryTarget}".`);
  }
  currentGalleryPhotos = photos;
  currentGalleryOpener = button;
  photoViewer.setAttribute("aria-label", `${button.dataset.galleryTitle} photo gallery`);
  showPhoto(0);
  document.documentElement.classList.add("photo-viewer-open");
  photoViewer.showModal();
});

photoViewerImageButton.addEventListener("click", () => {
  showPhoto(currentPhotoIndex + 1);
});

document.getElementById("photoViewerClose").addEventListener("click", () => {
  photoViewer.close();
});

photoViewer.addEventListener("click", event => {
  if (event.target === photoViewer) {
    photoViewer.close();
  }
});

photoViewer.addEventListener("close", () => {
  document.documentElement.classList.remove("photo-viewer-open");
  if (currentGalleryOpener && currentGalleryOpener.isConnected) currentGalleryOpener.focus();
});

document.addEventListener("keydown", event => {
  if (!photoViewer.open) {
    return;
  }

  if (event.key === "Escape") {
    event.preventDefault();
    photoViewer.close();
  } else if (event.key === "ArrowLeft") {
    showPhoto(currentPhotoIndex - 1);
  } else if (event.key === "ArrowRight") {
    showPhoto(currentPhotoIndex + 1);
  }
});

function appendTextElement(parent, tagName, className, text) {
  const element = document.createElement(tagName);
  if (className) element.className = className;
  element.textContent = text;
  parent.append(element);
  return element;
}

function vehicleBrandKey(brand) {
  const value = brand.toLowerCase().replace(/[^a-z0-9]/g, "");
  const knownBrands = ["hino", "isuzu", "mitsubishi", "toyota", "daihatsu", "hicom", "scania", "nissan"];
  return knownBrands.includes(value) ? value : "other";
}

function renderVehicle(vehicle) {
  const article = document.createElement("article");
  article.className = "featured-lorry";

  const gallery = document.createElement("div");
  gallery.className = "featured-lorry-gallery";
  const photos = vehicle.photos || [];
  const galleryId = `vehicle-${vehicle.id}`;
  if (photos.length) {
    const openButton = document.createElement("button");
    openButton.className = "lorry-gallery-open";
    openButton.type = "button";
    openButton.dataset.galleryTarget = galleryId;
    openButton.dataset.galleryTitle = vehicle.title;
    openButton.setAttribute("aria-label", `Open all ${photos.length} ${vehicle.title} photos`);
    const image = document.createElement("img");
    image.src = photos[0].src;
    image.alt = photos[0].alt || vehicle.title;
    image.loading = "lazy";
    image.decoding = "async";
    const count = document.createElement("span");
    count.className = "gallery-count";
    count.textContent = `▣ View ${photos.length} photo${photos.length === 1 ? "" : "s"}`;
    openButton.append(image, count);
    gallery.append(openButton);

    const photoData = document.createElement("ol");
    photoData.className = "lorry-gallery-data";
    photoData.dataset.galleryPhotos = galleryId;
    photoData.hidden = true;
    for (const photo of photos) {
      const item = document.createElement("li");
      item.dataset.src = photo.src;
      item.dataset.alt = photo.alt || vehicle.title;
      photoData.append(item);
    }
    gallery.append(photoData);
  } else {
    const image = document.createElement("img");
    image.src = "assets/lorry-freight.jpg";
    image.alt = vehicle.title;
    image.loading = "lazy";
    image.decoding = "async";
    image.className = "lorry-gallery-placeholder";
    gallery.append(image);
  }
  article.append(gallery);

  const content = document.createElement("div");
  content.className = "featured-lorry-content";
  const ribbon = document.createElement("div");
  ribbon.className = "featured-lorry-ribbon";
  appendTextElement(ribbon, "span", "", vehicle.featured ? "★ Featured" : "YL Kulai Motor");
  appendTextElement(ribbon, "span", "", vehicle.status === "sold" ? "Sold" : (vehicle.badge_label || "Ready stock"));
  content.append(ribbon);

  const details = document.createElement("div");
  details.className = "featured-lorry-details";
  appendTextElement(details, "p", "featured-lorry-type", vehicle.vehicle_type || vehicle.brand.toUpperCase());
  appendTextElement(details, "h4", "", vehicle.title);

  if (vehicle.features.length) {
    const facts = document.createElement("div");
    facts.className = "lorry-facts";
    facts.setAttribute("aria-label", "Vehicle highlights");
    for (const feature of vehicle.features) appendTextElement(facts, "span", "", feature);
    details.append(facts);
  }
  if (vehicle.specs) appendTextElement(details, "p", "lorry-model", vehicle.specs);
  if (vehicle.description) appendTextElement(details, "p", "featured-lorry-description", vehicle.description);

  if (vehicle.details.length) {
    const detailGrid = document.createElement("div");
    detailGrid.className = "lorry-details-grid";
    detailGrid.setAttribute("aria-label", "Vehicle details");
    for (const detailText of vehicle.details) {
      appendTextElement(detailGrid, "div", "lorry-detail", detailText);
    }
    details.append(detailGrid);
  }

  const enquiryText = `Hi, I'm interested in the ${vehicle.title}. Could you confirm availability and share more details?`;
  const enquiry = document.createElement("a");
  enquiry.className = "featured-lorry-whatsapp";
  enquiry.href = `https://wa.me/60122323700?text=${encodeURIComponent(enquiryText)}`;
  enquiry.target = "_blank";
  enquiry.rel = "noopener noreferrer";
  enquiry.textContent = "Enquire on WhatsApp";
  details.append(enquiry);
  content.append(details);
  article.append(content);
  return article;
}

async function loadPublicVehicles() {
  const status = document.getElementById("vehicleLoadStatus");
  try {
    const response = await fetch("/api/vehicles", { cache: "no-store" });
    if (!response.ok) throw new Error(`Vehicle request failed (${response.status}).`);
    const vehicles = await response.json();
    if (!Array.isArray(vehicles)) throw new Error("Vehicle data was not in the expected format.");

    const grouped = new Map();
    for (const vehicle of vehicles) {
      const key = vehicleBrandKey(vehicle.brand);
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key).push(vehicle);
    }

    for (const button of lorryBrandButtons) {
      const key = button.dataset.brandTarget;
      const count = (grouped.get(key) || []).length;
      const small = button.querySelector(".lorry-brand-info small");
      if (small) small.textContent = count ? `${count} listing${count === 1 ? "" : "s"}` : "Ask about availability";
    }

    document.querySelectorAll(".lorry-brand-panel").forEach(panel => {
      panel.querySelectorAll(".featured-lorry").forEach(article => article.remove());
      const key = panel.id.replace("brand-", "");
      const items = grouped.get(key) || [];
      if (items.length) {
        panel.querySelectorAll(".lorry-brand-empty").forEach(empty => empty.remove());
        const heading = panel.querySelector(".lorry-brand-panel-heading");
        const firstPanelContent = heading.nextSibling;
        for (const vehicle of items) panel.insertBefore(renderVehicle(vehicle), firstPanelContent);
      }
    });
    refreshPhotoGalleries();
    status.hidden = true;
  } catch (error) {
    console.error("Could not load vehicle listings:", error);
    status.textContent = "Live vehicle listings could not be loaded. The listings shown may be out of date; please contact us to confirm availability.";
    status.hidden = false;
  }
}

loadPublicVehicles();
