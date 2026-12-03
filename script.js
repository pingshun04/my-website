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
