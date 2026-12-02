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

const photoViewer = document.getElementById("photoViewer");
const photoViewerImage = document.getElementById("photoViewerImage");
const photoViewerImageButton = document.getElementById("photoViewerImageButton");
const photoViewerCount = document.getElementById("photoViewerCount");
const photoGalleries = new Map(Array.from(document.querySelectorAll("[data-gallery-photos]"), gallery => [
  gallery.dataset.galleryPhotos,
  Array.from(gallery.querySelectorAll("li"), photo => ({
    src: photo.dataset.src,
    alt: photo.dataset.alt
  }))
]));
const photoViewerOpeners = Array.from(document.querySelectorAll("[data-gallery-target]"));
let currentGalleryPhotos = [];
let currentGalleryOpener;
let currentPhotoIndex = 0;

function showPhoto(index) {
  currentPhotoIndex = (index + currentGalleryPhotos.length) % currentGalleryPhotos.length;
  const photo = currentGalleryPhotos[currentPhotoIndex];
  photoViewerImage.src = photo.src;
  photoViewerImage.alt = photo.alt;
  photoViewerCount.textContent = `${currentPhotoIndex + 1} / ${currentGalleryPhotos.length}`;
}

photoViewerOpeners.forEach(button => button.addEventListener("click", () => {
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
}));

document.getElementById("photoViewerPrevious").addEventListener("click", () => {
  showPhoto(currentPhotoIndex - 1);
});

document.getElementById("photoViewerNext").addEventListener("click", () => {
  showPhoto(currentPhotoIndex + 1);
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
  currentGalleryOpener.focus();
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
