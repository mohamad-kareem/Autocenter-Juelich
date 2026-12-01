export const DEFAULT_HERO_SLIDES = [
  {
    src: "/center-showroom.jpg",
    alt: "Showroom von Autocenter Jülich mit Gebrauchtwagen",
    position: "object-[center_55%]",
  },
  {
    src: "/center-aerial.jpg",
    alt: "Luftaufnahme des Autocenter Jülich und des Fahrzeugbestands",
    position: "object-[center_60%]",
  },
  {
    src: "/center-exterior.jpg",
    alt: "Beleuchteter Showroom von Autocenter Jülich am Abend",
    position: "object-[center_45%]",
  },
];

/** Bundled picture for the "Autokauf mit gutem Gefühl" section. */
export const DEFAULT_ABOUT_IMAGE = {
  src: "/center-showroom.jpg",
  alt: "Fahrzeuge im Showroom von Autocenter Jülich",
};

export function getHeroSlides() {
  return DEFAULT_HERO_SLIDES;
}

export function getAboutImage() {
  return DEFAULT_ABOUT_IMAGE;
}
