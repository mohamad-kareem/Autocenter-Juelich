export const DEFAULT_HERO_SLIDES = [
  {
    src: "/hero-showroom.jpg",
    alt: "Showroom von Autocenter Jülich mit Gebrauchtwagen",
    position: "object-[center_55%]",
  },
  {
    src: "/center.jpg",
    alt: "Showroom von Autocenter Jülich mit Verkauf und Finanzierung",
    position: "object-[center_40%]",
  },
  {
    src: "/center2.jpeg",
    alt: "Gebrauchtwagen im Showroom von Autocenter Jülich",
    position: "object-[center_60%]",
  },
];

/** Bundled picture for the "Autokauf mit gutem Gefühl" section. */
export const DEFAULT_ABOUT_IMAGE = {
  src: "/center2.jpeg",
  alt: "Fahrzeuge im Showroom von Autocenter Jülich",
};

export function getHeroSlides() {
  return DEFAULT_HERO_SLIDES;
}

export function getAboutImage() {
  return DEFAULT_ABOUT_IMAGE;
}
