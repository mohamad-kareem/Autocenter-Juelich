import { brandFromTitle, normFuel, normGearbox, normPower } from "./listingParser.js";
import { regYear } from "./dealCheck.js";

export const vehicleText = (value) => String(value || "").toLowerCase().normalize("NFD")
  .replace(/\p{Diacritic}/gu, "").replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, " ").trim();

export function normalizeBrand(value) {
  const brand = vehicleText(value);
  return { vw: "volkswagen", mercedes: "mercedes benz" }[brand] || brand;
}

const BODY_GROUPS = [
  /\b(?:variant|avant|touring|kombi|turnier|estate|combi|break|sw|t modell|allroad|alltrack|sports tourer)\b/,
  /\b(?:cabrio|cabriolet|roadster|spider|spyder|convertible)\b/,
  /\b(?:coupe|shooting brake|sportback)\b/,
  /\b(?:sportsvan|plus|active tourer|gran tourer|cross|stepway|kastenwagen)\b/,
];

const MINI_SERIES = [
  ["roadster", /\b(?:roadster|r59)\b/, 1],
  ["cabrio", /\b(?:cabrio(?:let)?|convertible|r52|r57|f57|f67)\b/, 1],
  ["coupe", /\b(?:coupe|r58)\b/, 2],
  ["countryman", /\bcountryman\b/, 3],
  ["clubman", /\bclubman\b/, 0],
  ["paceman", /\bpaceman\b/, 3],
];

export function vehicleIdentity(vehicle = {}) {
  const title = String(vehicle.name || vehicle.title || "");
  const make = brandFromTitle(title);
  const brand = normalizeBrand(vehicle.brand || make);
  const displayTitle = vehicleText(title);
  let modelText = vehicleText(vehicle.model) || displayTitle;
  const titleBrand = vehicleText(make);
  const prefix = [titleBrand, brand].find((value) => value && modelText.startsWith(value + " "));
  if (prefix) modelText = modelText.slice(prefix.length + 1);
  modelText = modelText.replace(/^(cx|mx|rav|id)\s*(\d+)\b/, "$1 $2");
  if (["audi", "bmw", "volvo"].includes(brand)) modelText = modelText.replace(/^([a-z]{1,2}) (\d+)\b/, "$1$2");
  let model = modelText.match(/^(?:model [3sxy]|range rover(?: (?:sport|evoque|velar))?|land cruiser|grand (?:scenic|vitara|cherokee)|[a-z0-9]+ klasse|(?:cx|mx|rav|id|ds) \d+|t (?:roc|cross)|[chs] max|[chz]r v|c hr|e tron|[efi] pace|x trail|[1-8]er|[a-z0-9]+)\b/)?.[0] || "";
  const hay = `${modelText} ${displayTitle} ${vehicleText(vehicle.bodyType)}`;
  const miniIdentity = `${displayTitle} ${modelText}`;
  const miniSeries = brand === "mini" ? MINI_SERIES.find(([, pattern]) => pattern.test(miniIdentity)) : null;
  if (miniSeries) {
    const trim = miniIdentity.match(/\bcooper(?: (?:se|sd|s|d))?\b/)?.[0];
    const works = /\b(?:john cooper works|jcw)\b(?! (?:optik|paket|line|style))/.test(miniIdentity);
    model = works ? "jcw" : trim || miniSeries[0];
  }
  const variant = miniSeries?.[0] || hay.match(/\b(yaris cross|corolla cross|golf plus|golf sportsvan|active tourer|gran tourer|id buzz)\b/)?.[0] || "";
  const afterModel = (value) => value.startsWith(model + " ") ? value.slice(model.length + 1) : "";
  const titleModel = titleBrand ? displayTitle.slice(titleBrand.length).trim() : displayTitle;
  const generationPattern = /^(i{1,3}|iv|v|vi{0,3}|ix|x|[a-z]\d{2})(?=\s|$)/;
  let generation = afterModel(modelText).match(generationPattern)?.[1] || afterModel(titleModel).match(generationPattern)?.[1] || "";
  const corsa = brand === "opel" && model === "corsa";
  const fuel = normFuel(vehicle.fuel);
  let gearbox = normGearbox(vehicle.gearbox);
  const kw = Number(vehicle.kw) || normPower(vehicle.power || (corsa ? title : ""), { ps: vehicle.powerPs ?? undefined }).kw || null;
  if (corsa) {
    const registration = Number(vehicle.year) || regYear(vehicle.firstRegistration);
    const year = Math.floor(registration || 0);
    const trimGeneration = /^[a-f](?=\s|$)/;
    const explicit = afterModel(titleModel).match(trimGeneration)?.[0] || afterModel(modelText).match(trimGeneration)?.[0];
    const electric = fuel === "Elektro" || (!fuel && year >= 2020 && /\bcorsa-e\b/i.test(title));
    if (electric) generation = "f";
    else if (explicit) generation = explicit;
    else if (year >= 2020 || (year === 2019 && /\b1[.,]2\s*(?:t\b|turbo|direct inj)/i.test(title))) generation = "f";
    else if ((year >= 2015 && year <= 2018) || (year === 2019 && (/\b1[.,]4\b/.test(title) || (fuel === "Benzin" && kw === 66)))) generation = "e";

    if (/\b(?:halb ?automatik|easytronic)\b/.test(vehicleText(`${vehicle.gearbox || ""} ${title}`))) gearbox = "Halbautomatik";
    else if (!gearbox && /\b(?:vollautomatik|automatik|autom|aut)\b/.test(displayTitle)) gearbox = "Automatik";
  }
  return {
    key: brand && model && model !== brand ? `${brand} ${model}` : "",
    brand, variant, generation,
    body: miniSeries?.[2] ?? BODY_GROUPS.findIndex((re) => re.test(hay)),
    fuel, gearbox, kw,
  };
}

export function sameVehicleType(a, b) {
  const corsa = a.key === "opel corsa";
  return Boolean(a.key && a.key === b.key && a.variant === b.variant &&
    a.body === b.body &&
    (a.generation === b.generation || (!corsa && (!a.generation || !b.generation))) &&
    (!a.fuel || !b.fuel || a.fuel === b.fuel) &&
    (!a.gearbox || a.gearbox === b.gearbox || (!corsa && !b.gearbox)) &&
    (!a.kw || !b.kw || Math.abs(a.kw - b.kw) / a.kw <= 0.2));
}
