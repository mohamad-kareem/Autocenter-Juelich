// Options shared by the public sell-your-car form and server validation.

export const FUEL_OPTIONS = ["Benzin", "Diesel", "Hybrid", "Elektro", "Autogas (LPG)", "Erdgas (CNG)", "Andere"];
export const GEARBOX_OPTIONS = ["Schaltgetriebe", "Automatik"];
export const CONDITION_OPTIONS = ["Sehr gut", "Gut", "Gebraucht", "Reparaturbedürftig", "Defekt"];
export const ACCIDENT_OPTIONS = [
  { value: "ja", label: "Ja, unfallfrei" },
  { value: "nein", label: "Nein, Unfallschaden" },
  { value: "unbekannt", label: "Unbekannt" },
];

export const MAX_TRADEIN_PHOTOS = 8;

