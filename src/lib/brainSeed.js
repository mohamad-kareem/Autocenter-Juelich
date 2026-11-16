export const BRAIN_SEED_VERSION = 2;

/**
 * Version of the delivered knowledge (weak points, cost words, demand rules).
 * A higher number only ADDS the new entries to the saved brain – own edits stay
 * (see mergeKnowledge in lib/brainServer.js). BRAIN_SEED_VERSION stays, so the
 * learned correction from earlier checks is kept.
 */
export const KNOWLEDGE_VERSION = 5;

/** delivered entries taken back again – removed from saved brains when merging */
export const REMOVED_KNOWLEDGE = { costWords: ["smoker"] };

export const SEED_SETTINGS = {
  recon: 350,
  transport: 150,
  warrantyPct: 3,
  saleDiscountPct: 5,
  margin25a: true,
  costPerDay: 7,
  baseStandDays: 45,
  negotiateRangePct: 15,
  fraudBelowMarketPct: 30,
  huCost: 250,
  minProfit: 1500,
  targetProfit: 2500,
  minProfitPct: 25,
  targetProfitPct: 35,
  minProfitFloor: 500,
  driverHourly: 12,
  trainTimeFactor: 1.5,
  trainExtraMin: 30,
  useLearned: true,
};

const usedCar = "https://www.adac.de/rund-ums-fahrzeug/auto-kaufen-verkaufen/gebrauchtwagenkauf/gebrauchtwagen-kaufen/";
const testDrive = "https://www.adac.de/rund-ums-fahrzeug/auto-kaufen-verkaufen/neuwagenkauf/vor-dem-kauf/";
const battery = "https://www.adac.de/rund-ums-fahrzeug/elektromobilitaet/elektroauto/batteriecheck-elektroauto/";
const timingBelt = "https://www.adac.de/rund-ums-fahrzeug/ausstattung-technik-zubehoer/zahnriemenwechsel/";
const pureTech = "https://www.stellantis.com/en/contacts/puretech-compensation-platform";
const ea111 = "https://carwiki.de/vw-ea111-motor";
const ea888 = "https://www.autobild.de/artikel/oel-saufende-tfsi-motoren-11525331.html";
const dsg = "https://carwiki.de/vw-DSG-probleme/";
const n47 = "https://www.auto-motor-und-sport.de/tech-zukunft/steuerkettenprobleme-bei-bmw-n47-motoren-symptome-kosten-loesungen/";
const n20 = "https://carwiki.de/bmw-n20-motor";
const prince = "https://gebrauchtwagenberater.de/tickende-zeitbombe-so-zuverlaessig-ist-der-prince-motor-von-psa-und-bmw/";
const h5ft = "https://autoscore.pro/engine/1.2-tce-h5ft";
const ecoBoost = "https://www.autobild.de/artikel/zahnriemen-im-oelbad-28648449.html";
const powerShift = "https://carwiki.de/ford-getriebe-probleme";
const m271 = "https://gebrauchtwagenberater.de/m271-probleme/";
const vag = ["Volkswagen", "Audi", "Seat", "Cupra", "Skoda"];

// These rules specify what to verify at intake. They do not diagnose defects or declare an interval due.
export const SEED_ISSUES = [
  { id: "identity", pattern: ".", level: "info", text: "FIN und Halter anhand der Originalpapiere abgleichen. Bei Verkauf im Auftrag Vollmacht prüfen.", source: usedCar },
  { id: "history", pattern: ".", level: "info", text: "Kilometerstand mit HU-Berichten, Wartungshistorie und Rechnungen abgleichen. Beide Schlüssel vorlegen lassen.", source: usedCar },
  { id: "paint", pattern: ".", level: "info", text: "Bei Tageslicht Spaltmaße, Lackschicht und Unterboden prüfen. Vorschäden dokumentieren und Reparaturbelege anfordern.", source: usedCar },
  { id: "test-drive", pattern: ".", level: "info", text: "Kaltstart und Probefahrt vereinbaren. Lenkung, Bremsen, Fahrwerk, Warnlampen und Ausstattung testen.", source: testDrive },
  { id: "tire-check", pattern: ".", kmFrom: 40000, level: "info", text: "Profiltiefe, DOT, Flanken und gleichmäßigen Abrieb prüfen. Zweiten Radsatz separat bewerten.", source: testDrive },
  { id: "high-mileage", pattern: ".", kmFrom: 150000, level: "info", text: "Bei hoher Laufleistung Unterboden, Lager, Manschetten, Bremsleitungen und Ölspuren auf der Bühne prüfen." },
  { id: "hu-report", pattern: ".", missingField: "tuevUntil", level: "info", text: "Letzten HU-Bericht, Ablaufdatum und dort vermerkte Mängel anfordern.", source: usedCar },
  { id: "timing-belt", pattern: ".", fuel: "Benzin|Diesel|Hybrid", level: "info", text: "Anhand von FIN oder Motorcode klären, ob ein Zahnriemen verbaut ist und welches Zeit- und Laufleistungsintervall gilt.", source: timingBelt },
  { id: "diesel-use", pattern: ".", fuel: "Diesel", kmFrom: 80000, level: "info", text: "Bei Diesel: Fahrprofil erfragen und bei Auffälligkeiten DPF-Beladung, Regeneration und Abgassystem auslesen." },
  { id: "diesel-scr", pattern: "\\b(?:adblue|scr)\\b", scope: "listing", fuel: "Diesel", level: "info", text: "SCR-System: Bei Warnung Fehlercode und Werkstattbefund anfordern. Start-Countdown vor Ankauf abklären." },
  { id: "automatic", pattern: ".", gearbox: "Automatik", level: "info", text: "Automatik kalt und warm testen. Rangieren, Rückwärtsgang und Anfahren prüfen. Getriebecode und Wartungsnachweis anfordern.", source: testDrive },
  { id: "manual", pattern: ".", gearbox: "Schaltgetriebe", kmFrom: 90000, level: "info", text: "Kupplung unter Last, Schleifpunkt und Geräusche beim Anfahren prüfen." },
  { id: "awd", pattern: "\\b(?:allrad|quattro|4motion|xdrive|4matic|awd|4x4)\\b", level: "info", text: "Bei Allrad auf gleiche Reifenabmessungen und ähnlichen Verschleiß achten. Wartung und Geräusche im Antrieb prüfen." },
  { id: "tow", pattern: "\\b(?:anhängerkupplung|ahk|zugfahrzeug)\\b", scope: "listing", level: "info", text: "Anhängerbetrieb erfragen. Kupplung, Kühlsystem, Heckbefestigung und Steckdose prüfen." },
  { id: "convertible", pattern: "\\b(?:cabrio|cabriolet|roadster|spider|spyder)\\b", level: "info", text: "Verdeck vollständig betätigen. Dichtungen, Abläufe und Feuchtigkeit im Innenraum prüfen." },
  { id: "sunroof", pattern: "\\b(?:panoramadach|panorama dach|schiebedach)\\b", scope: "listing", level: "info", text: "Dachmechanik und Wasserabläufe prüfen. Dachhimmel und Fußräume auf Feuchtigkeit ansehen." },
  { id: "air-suspension", pattern: "\\b(?:luftfahrwerk|luftfederung|airmatic)\\b", scope: "listing", level: "info", text: "Fahrzeughöhe nach Standzeit vergleichen. Kompressorlauf und Höhenverstellung testen." },
  { id: "gas", pattern: ".", fuel: "LPG|CNG|Autogas|Erdgas", level: "info", text: "Unterlagen der Gasanlage, Tankkennzeichnung, Prüfnachweise und Betrieb mit beiden Kraftstoffen prüfen." },
  { id: "ev-battery", pattern: ".", fuel: "Elektro|Hybrid", level: "warn", text: "Traktionsbatterie prüfen. Aktuellen Batterietest und Bedingungen der Restgarantie anfordern. Reichweitenanzeige allein reicht für die Bewertung nicht.", source: battery },
  { id: "ev-charge", pattern: ".", fuel: "Elektro|Hybrid", level: "info", text: "Bei Fahrzeugen mit Ladeanschluss Laden praktisch testen und Kabel prüfen. Bei Elektroautos Unterboden und Batteriegehäuse ansehen.", source: battery },
  { id: "battery-lease", pattern: "\\b(?:batteriemiete|mietbatterie|akku miete|batterie gemietet)\\b", scope: "listing", level: "warn", text: "Batterieeigentum und laufende Kosten schriftlich klären. Kaufpreis mit Mietbatterie separat vergleichen." },
  { id: "puretech-check", brands: ["Peugeot", "Citroën", "DS", "DS Automobiles", "Opel"], pattern: "\\bpure\\s*tech\\b|\\beb[012][a-z0-9]*\\b", level: "warn", text: "Bei älteren PureTech 1.0/1.2 Motorcode und Produktionsdatum abgleichen. Ölverbrauch und Zahnriemenzustand anhand der Wartungsbelege prüfen.", source: pureTech },
  { id: "camera-radar", pattern: "\\b(?:abstandstempomat|acc|frontkamera|radarsensor)\\b", scope: "listing", level: "info", text: "Assistenzsysteme testen. Nach Front- oder Scheibenreparatur Kalibrierungsnachweis anfordern." },
  { id: "modified", pattern: "\\b(?:chiptuning|tiefergelegt|distanzscheiben|leistungssteigerung)\\b", scope: "listing", level: "warn", text: "Umbauten und Originalteile dokumentieren. Nachweise und Eintragungen vor Ankauf prüfen.", source: usedCar },

  // Known series problems of engines and gearboxes (planning ranges incl. parts and labour).
  // They only apply when the listing names the engine/model and the year fits; "erledigt" when the listing says so.
  {
    id: "vag-ea111-chain", since: 3, brands: vag, pattern: "^(?!.*\\b(?:golf\\s*(?:vii|7)|polo\\s*(?:6c|vi|6)|octavia\\s*(?:iii|3)|leon\\s*(?:iii|3|5f)|a3\\s*8v|ibiza\\s*6j\\s*fl)\\b).*\\b1[.,][24]\\s*t[f]?si\\b", fuel: "Benzin", yearFrom: 2006, yearTo: 2012,
    donePattern: "\\bsteuerkette(?:(?!nicht|kein)(?:[^.!?\\n]|\\.(?=\\d))){0,40}\\b(?:neu|erneuert|gewechselt|getauscht)\\b|\\bneue steuerkette\\b",
    level: "warn", costFrom: 900, costTo: 2000, source: ea111,
    text: "1.2/1.4 TSI (EA111, bis ca. 2012 – nicht der Nachfolger EA211 im Golf VII): Steuerkette und Kettenspanner sind eine bekannte Schwachstelle. Kaltstart auf Rasseln prüfen und Nachweis über einen Kettenwechsel anfordern.",
  },
  {
    id: "vag-ea888-oil", since: 3, brands: vag, pattern: "\\b(?:1[.,]8|2[.,]0)\\s*t[f]?si\\b", fuel: "Benzin", yearFrom: 2008, yearTo: 2012,
    donePattern: "\\b(?:kolben|kolbenringe)(?:(?!nicht|kein)(?:[^.!?\\n]|\\.(?=\\d))){0,40}\\b(?:neu|erneuert|gewechselt|getauscht)\\b",
    level: "warn", costFrom: 1500, costTo: 5000, source: ea888,
    text: "1.8/2.0 TFSI (EA888 Gen. 1/2, ca. 2008–2012): erhöhter Ölverbrauch durch Kolbenringe ist bekannt. Ölverbrauch erfragen, Belege über Kolbentausch und Steuerkette anfordern.",
  },
  {
    // the title often only says "Passat Highline" – 118 kW (160 PS) petrol of these years is a 1.4 TSI twincharger or a 1.8 TSI
    id: "vag-118kw-tsi", since: 4, brands: vag, pattern: "^(?!.*\\bt[f]?si\\b).", fuel: "Benzin", kwFrom: 118, kwTo: 118, yearFrom: 2008, yearTo: 2012,
    donePattern: "\\b(?:steuerkette|kolben|kolbenringe)(?:(?!nicht|kein)(?:[^.!?\\n]|\\.(?=\\d))){0,40}\\b(?:neu|erneuert|gewechselt|getauscht)\\b",
    level: "warn", costFrom: 1000, costTo: 4000, source: ea888,
    text: "160-PS-Benziner (118 kW, 2008–2012) = 1.4 TSI Twincharger oder 1.8 TSI: Steuerkette und Ölverbrauch sind bei beiden bekannt. Motorcode anhand der FIN klären, Kaltstart und Ölverbrauch prüfen, Belege anfordern.",
  },
  {
    id: "vag-dq200", since: 3, brands: vag, pattern: "\\b(?:dsg|s[ -]?tronic|doppelkupplung)\\b", scope: "listing", gearbox: "Automatik", kwMax: 110, yearFrom: 2008, yearTo: 2016,
    donePattern: "\\b(?:mechatronik|kupplung)(?:(?!nicht|kein)(?:[^.!?\\n]|\\.(?=\\d))){0,40}\\b(?:neu|erneuert|gewechselt|getauscht)\\b",
    level: "warn", costFrom: 1000, costTo: 2500, source: dsg,
    text: "7-Gang-DSG (DQ200, trockene Kupplung) bei kleineren Motoren: Mechatronik und Kupplung sind bekannte Schwachstellen. Anfahren ohne Rupfen testen, Fehlerspeicher auslesen, Belege anfordern.",
  },
  {
    id: "bmw-n47-chain", since: 3, brands: ["BMW"], pattern: "\\b(?:11[68]|12[03]|31[68]|320|51[68]|520)\\s?d\\b|\\bx[13]\\s*[sx]drive\\s*(?:1[68]|2[03])\\s?d\\b", fuel: "Diesel", yearFrom: 2007, yearTo: 2014,
    donePattern: "\\bsteuerkette(?:(?!nicht|kein)(?:[^.!?\\n]|\\.(?=\\d))){0,40}\\b(?:neu|erneuert|gewechselt|getauscht)\\b|\\bneue steuerkette\\b",
    level: "warn", costFrom: 2000, costTo: 4000, source: n47,
    text: "BMW 4-Zylinder-Diesel N47 (ca. 2007–2014): Steuerkette sitzt getriebeseitig, Wechsel nur mit Motorausbau. Auf Rasseln achten und Nachweis über Kettenwechsel anfordern.",
  },
  {
    id: "bmw-n20-chain", since: 3, brands: ["BMW"], pattern: "\\b(?:125|22[058]|32[058]|42[058]|52[08])\\s?i\\b|\\bx[1345]\\s*[sx]drive\\s*(?:20|28)\\s?i\\b|\\bz4\\s*s?drive\\s*(?:20|28)\\s?i\\b", fuel: "Benzin", yearFrom: 2011, yearTo: 2015,
    donePattern: "\\b(?:steuerkette|kettenführung)(?:(?!nicht|kein)(?:[^.!?\\n]|\\.(?=\\d))){0,40}\\b(?:neu|erneuert|gewechselt|getauscht)\\b",
    level: "warn", costFrom: 1500, costTo: 3000, source: n20,
    text: "BMW 2.0-Turbo-Benziner N20 (ca. 2011–2015): Kettenführung und Steuerkette sind eine bekannte Schwachstelle. Kaltstart auf Rasseln prüfen, Nachweis anfordern.",
  },
  {
    id: "psa-prince", since: 3, brands: ["Peugeot", "Citroën", "DS", "DS Automobiles"], pattern: "\\b1[.,]6\\s*(?:thp|vti)\\b", fuel: "Benzin", yearFrom: 2007, yearTo: 2014,
    donePattern: "\\bsteuerkette(?:(?!nicht|kein)(?:[^.!?\\n]|\\.(?=\\d))){0,40}\\b(?:neu|erneuert|gewechselt|getauscht)\\b",
    level: "warn", costFrom: 1200, costTo: 2500, source: prince,
    text: "1.6 THP/VTi (Prince-Motor, ca. 2007–2014): Steuerkette, Ölverbrauch und Ventilverkokung sind bekannt. Kaltstart, Ölstand und Wartungsbelege prüfen.",
  },
  {
    id: "mini-prince", since: 3, brands: ["MINI"], pattern: "\\bcooper\\b|\\bjcw\\b|\\bjohn cooper works\\b", fuel: "Benzin", yearFrom: 2006, yearTo: 2013,
    donePattern: "\\bsteuerkette(?:(?!nicht|kein)(?:[^.!?\\n]|\\.(?=\\d))){0,40}\\b(?:neu|erneuert|gewechselt|getauscht)\\b",
    level: "warn", costFrom: 1200, costTo: 2500, source: prince,
    text: "MINI Cooper/Cooper S (R56-Generation, ca. 2006–2013, Prince-Motor): Steuerkette, Ölverbrauch und Ventilverkokung sind bekannt. Kaltstart und Ölstand prüfen, Belege anfordern.",
  },
  {
    id: "bmw-n13-prince", since: 3, brands: ["BMW"], pattern: "\\b(?:11[46]|118|120)\\s?i\\b", fuel: "Benzin", yearFrom: 2011, yearTo: 2015,
    donePattern: "\\bsteuerkette(?:(?!nicht|kein)(?:[^.!?\\n]|\\.(?=\\d))){0,40}\\b(?:neu|erneuert|gewechselt|getauscht)\\b",
    level: "warn", costFrom: 1200, costTo: 2500, source: prince,
    text: "BMW 114i/116i/118i/120i (N13 aus der Prince-Familie, ca. 2011–2015): Steuerkette und Ölverbrauch sind bekannt. Kaltstart auf Rasseln prüfen, Belege anfordern.",
  },
  {
    id: "renault-h5ft", since: 3, brands: ["Renault", "Dacia", "Nissan", "Mercedes-Benz"], pattern: "\\b1[.,]2\\s*(?:tce|dig[- ]?t)\\b|\\btce\\s*1[123]0\\b", fuel: "Benzin", yearFrom: 2012, yearTo: 2016,
    level: "warn", costFrom: 1500, costTo: 5000, source: h5ft,
    text: "1.2 TCe / DIG-T (H5Ft, ca. 2012–2016): erhöhter Ölverbrauch bis zum Motorschaden ist bekannt. Ölverbrauch, Software-Update und Kulanzbelege prüfen.",
  },
  {
    id: "ford-ecoboost-belt", since: 3, brands: ["Ford"], pattern: "\\b1[.,]0\\s*eco\\s*boost\\b|\\b1[.,]0\\s*ecob\\b", fuel: "Benzin", yearFrom: 2012, yearTo: 2020,
    donePattern: "\\bzahnriemen(?:(?!nicht|kein)(?:[^.!?\\n]|\\.(?=\\d))){0,40}\\b(?:neu|erneuert|gewechselt|getauscht)\\b",
    level: "warn", costFrom: 600, costTo: 1500, source: ecoBoost,
    text: "1.0 EcoBoost: Zahnriemen läuft im Öl (vorgeschriebenes Öl und Intervall wichtig), frühe Baujahre auch Kühlmittelverlust/Überhitzung. Wartungsbelege und Riemenzustand prüfen.",
  },
  {
    id: "ford-powershift", since: 3, brands: ["Ford"], pattern: "\\b(?:fiesta|focus|b-?max|c-?max|ecosport)\\b", gearbox: "Automatik", yearFrom: 2010, yearTo: 2018,
    donePattern: "\\b(?:kupplung|getriebesteuer\\w*)(?:(?!nicht|kein)(?:[^.!?\\n]|\\.(?=\\d))){0,40}\\b(?:neu|erneuert|gewechselt|getauscht)\\b",
    level: "warn", costFrom: 1000, costTo: 2500, source: powerShift,
    text: "Ford PowerShift-Doppelkupplung (Fiesta/Focus/B-/C-Max/EcoSport, ca. 2010–2018): Kupplung und Getriebesteuerung sind bekannte Schwachstellen. Anfahren, Rupfen und Fehlerspeicher prüfen.",
  },
  {
    id: "mb-m271-chain", since: 3, brands: ["Mercedes-Benz"], pattern: "\\bkompressor\\b|\\b(?:c|e|clk|slk)\\s*(?:180|200|250)\\s*(?:cgi|kompressor)\\b", fuel: "Benzin", yearFrom: 2002, yearTo: 2011,
    donePattern: "\\bsteuerkette(?:(?!nicht|kein)(?:[^.!?\\n]|\\.(?=\\d))){0,40}\\b(?:neu|erneuert|gewechselt|getauscht)\\b",
    level: "warn", costFrom: 1000, costTo: 3500, source: m271,
    text: "Mercedes 4-Zylinder M271 (Kompressor/CGI, ca. 2002–2011): Steuerkette und Nockenwellenversteller sind bekannt. Kaltstart auf Rasseln prüfen, Fehlerspeicher (Nockenwellenstellung) auslesen.",
  },
  {
    id: "ev-km-age", since: 3, pattern: ".", fuel: "Elektro", yearTo: 2018, level: "info", source: battery,
    text: "Ältere Elektroautos (bis ca. 2018): Batteriezustand (SoH) entscheidet über den Wert. Ohne aktuelles Batteriezertifikat ist der Verkaufspreis schwer zu halten.",
  },
];

const due = "(?:ist |sind )?(?:fällig|überfällig|verschlissen|muss(?: [^.!?,;\\n]{0,30})? (?:gewechselt|ersetzt|erneuert|gemacht) werden|müssen(?: [^.!?,;\\n]{0,30})? (?:gewechselt|ersetzt|erneuert|gemacht) werden|steht an)";
const broken = "(?:ist |sind )?(?:defekt|kaputt|ohne funktion|funktioniert nicht|funktionieren nicht)";
const parts = (pattern, evidence) => `\\b(?:${pattern})\\s+(?:${evidence})\\b`;

const NEW_WORDS_V3 = new Set(["catalyst", "injector", "misfire", "water-pump", "infotainment", "seat-heating"]);
const NEW_WORDS_V4 = new Set();

// Editable dealership allowances in euros. The listing must describe a symptom or due work.
export const SEED_COST_WORDS = [
  ["service", "Inspektion", 300, parts("service|inspektion|wartung|ölwechsel", due)],
  ["hu", "HU/AU und kleine Mängel", 250, "\\b(?:ohne|kein) (?:tüv|hu)\\b|" + parts("tüv|hu", "abgelaufen|fällig|ist abgelaufen")],
  ["timing-belt", "Zahnriemensatz", 800, parts("zahnriemen", due)],
  ["chain", "Steuerkette abklären", 1500, parts("steuerkette|kette", "rasselt|gelängt|ist gelängt|" + due)],
  ["brakes", "Bremsen (eine Achse)", 400, parts("bremsen(?: vorne| hinten)?|bremsscheiben(?: vorne| hinten)?|bremsbeläge(?: vorne| hinten)?", due)],
  ["tires", "Reifensatz", 480, parts("reifen|sommerreifen|winterreifen|allwetterreifen", "abgefahren|" + due)],
  ["alignment", "Achsvermessung", 120, "\\bspur (?:verstellt|muss eingestellt werden)\\b"],
  ["ac", "Klimaanlage prüfen und instand setzen", 650, parts("klima|klimaanlage", "kühlt nicht|geht nicht|" + broken)],
  ["clutch", "Kupplung", 1050, parts("kupplung", "rutscht|" + due)],
  ["starter-battery", "12-V-Batterie", 200, parts("starterbatterie|12[ -]?v[ -]?batterie", "leer|schwach|" + broken)],
  ["alternator", "Lichtmaschine", 550, parts("lichtmaschine|generator", "lädt nicht|" + broken)],
  ["starter", "Anlasser", 480, parts("anlasser|starter", "dreht nicht|" + broken)],
  ["exhaust", "Abgasanlage", 430, parts("auspuff|endtopf|abgasanlage|flexrohr", "undicht|durchgerostet|" + broken)],
  ["dpf", "Partikelfilter prüfen und reinigen", 700, parts("dpf|partikelfilter", "voll|verstopft|" + broken)],
  ["egr", "AGR-System", 600, parts("agr|agr[ -]?ventil", "verkokt|klemmt|" + broken)],
  ["scr", "SCR/AdBlue Diagnose und Reserve", 850, parts("adblue[ -]?pumpe|adblue[ -]?tank|nox[ -]?sensor|scr[ -]?system", broken)],
  ["turbo", "Turbolader", 1400, parts("turbo|turbolader", "pfeift laut|verliert öl|" + broken)],
  ["oil-leak", "Ölleck lokalisieren und abdichten", 550, "\\b(?:ölverlust|verliert öl|öl tropft|ölwanne undicht)\\b"],
  ["coolant", "Kühlmittelverlust abklären", 500, "\\b(?:kühlmittelverlust|verliert kühlmittel|kühler undicht)\\b"],
  ["shocks", "Stoßdämpfer (eine Achse)", 520, parts("stoßdämpfer|stossdämpfer|federbeine?", "undicht|" + due + "|" + broken)],
  ["springs", "Fahrwerksfedern (eine Achse)", 430, parts("feder|fahrwerksfeder|spiralfeder", "gebrochen|ist gebrochen")],
  ["wheel-bearing", "Radlager", 330, parts("radlager", "brummt|hat spiel|" + broken)],
  ["suspension", "Querlenker oder Koppelstange", 360, parts("querlenker|koppelstange|traggelenk", "ausgeschlagen|hat spiel|" + broken)],
  ["steering", "Lenkung prüfen und instand setzen", 900, parts("lenkgetriebe|servolenkung", "undicht|fällt aus|" + broken)],
  ["transmission", "Getriebediagnose und Reparaturreserve", 1200, parts("dsg|getriebe|automatikgetriebe", "ruckelt|rupft|rutscht|schaltet hart|geht in den notlauf")],
  ["glass", "Frontscheibe", 580, "\\b(?:steinschlag in der (?:front|windschutz)scheibe|riss in der (?:front|windschutz)scheibe|(?:front|windschutz)scheibe gerissen)\\b"],
  ["body", "Karosserie und Lack", 380, "\\b(?:lackschaden|parkrempler|delle(?:n)?|tiefe(?:r|n)? kratzer|stoßstange gerissen)\\b"],
  ["rust", "Korrosionsarbeiten abklären", 600, "\\b(?:rost am (?:schweller|radlauf|unterboden)|durchgerostet|rostblasen)\\b"],
  ["key", "Zweitschlüssel und Anlernen", 300, "\\b(?:nur (?:ein|1) schlüssel|zweitschlüssel fehlt|schlüssel fehlt)\\b"],
  ["lights", "Scheinwerfer oder Rückleuchte", 500, parts("scheinwerfer|rückleuchte|rücklicht", "undicht|" + broken)],
  ["window", "Fensterheber", 300, parts("fensterheber", "klemmt|geht nicht|" + broken)],
  ["roof", "Dachmechanik oder Abdichtung", 800, parts("verdeck|panoramadach|schiebedach", "undicht|klemmt|öffnet nicht|" + broken)],
  ["parking", "Einparkhilfe", 280, parts("parksensor|parksensoren|einparkhilfe|rückfahrkamera", broken)],
  ["charging", "Ladeproblem diagnostizieren", 400, "\\b(?:lädt nicht|ladebuchse defekt|ladeanschluss defekt|ladefehler)\\b"],
  ["catalyst", "Katalysator", 900, parts("kat|katalysator", "verstopft|" + broken)],
  ["injector", "Injektor / Einspritzdüse", 900, parts("injektor(?:en)?|einspritzdüsen?|düsen", "undicht|" + broken)],
  ["misfire", "Zündung (Spulen/Kerzen) und Diagnose", 300, "\\b(?:zündaussetzer|motor ruckelt|läuft auf drei zylindern|zündspule defekt)\\b"],
  ["water-pump", "Wasserpumpe / Thermostat", 450, parts("wasserpumpe|thermostat", "undicht|" + broken)],
  ["infotainment", "Navi / Display", 400, parts("navi|navigationssystem|display|radio|infotainment", broken)],
  ["seat-heating", "Sitzheizung / Komfortelektrik", 250, parts("sitzheizung|zentralverriegelung|klimabedienteil", broken)],
  ["instrument", "Fehlerspeicher und Diagnose", 180, "\\b(?:motorkontrollleuchte|airbagleuchte|abs[ -]?leuchte|warnleuchte)\\s+(?:leuchtet|brennt|ist an)\\b"],
].map(([id, item, cost, pattern]) => ({ id, item, cost, pattern, ...(NEW_WORDS_V3.has(id) ? { since: 3 } : NEW_WORDS_V4.has(id) ? { since: 4 } : {}) }));

// Planning assumptions until enough real dealership outcomes exist for the vehicle type.
// The first matching segment counts. Days are added to the base standing time (negative = sells faster).
export const SEED_DEMAND = {
  brands: {
    high: ["Volkswagen", "Toyota", "Skoda", "Mercedes-Benz", "BMW", "Audi"],
    low: ["Chevrolet", "Lancia", "Infiniti", "Lada", "SsangYong", "Daihatsu", "Jaguar", "Alfa Romeo", "Maserati"],
    highDays: -5,
    lowDays: 12,
  },
  segments: [
    { id: "open", label: "Offenes Fahrzeug (Saison)", pattern: "\\b(cabrio|cabriolet|roadster|spider|spyder)\\b", days: 0, season: true },
    { id: "commercial", label: "Nutzfahrzeug / Kastenwagen", pattern: "\\b(kastenwagen|pritsche|pritschenwagen)\\b", days: 8 },
    { id: "luxury", since: 3, label: "Oberklasse – kleiner Käuferkreis", pattern: "\\b(s[- ]klasse|7er|a8|phaeton|panamera|maybach|cls)\\b", days: 12 },
    {
      id: "suv", since: 3, label: "SUV / Crossover gefragt",
      pattern: "\\b(suv|geländewagen|crossover|tiguan|t-?roc|t-?cross|taigo|karoq|kamiq|kodiaq|ateca|arona|tarraco|qashqai|juke|x-?trail|kuga|puma|ecosport|sportage|niro|stonic|tucson|kona|bayon|captur|kadjar|duster|2008|3008|5008|c3 aircross|c5 aircross|mokka|crossland|grandland|x1|x2|x3|q2|q3|q5|gla|glb|glc|c-?hr|rav4|yaris cross|cx-3|cx-30|cx-5|vitara|s-cross|ix35|asx|eclipse cross|outlander)\\b",
      days: -6,
    },
  ],
  fuel: [
    { id: "diesel-old", since: 3, fuel: "Diesel", yearTo: 2014, euroMax: 5, days: 12, label: "Diesel vor Euro 6 – Fahrverbote und Steuer schrecken ab" },
    { id: "lpg", since: 3, fuel: "Autogas", days: 8, label: "Autogas-Umrüstung – kleiner Käuferkreis" },
  ],
  colors: { good: [], bad: ["gelb", "orange", "lila", "violett", "pink", "rosa", "gold"], badDays: 8 },
  price: [{ from: 40000, days: 12, label: "ab 40.000 €" }],
  ageYearsSlow: 14,
  ageDays: 10,
  kmSlow: 170000,
  kmDays: 12,
  ownersSlow: 4,
  ownersDays: 5,
  automaticBonusFromPrice: 15000,
  automaticDays: -5,
  // a manual gearbox in a higher price class sells slower
  manualSlowFromPrice: 25000,
  manualDays: 7,
};

/** the demand values of the earlier delivery – only these are replaced by the new knowledge */
export const SEED_DEMAND_V2 = { brandsHighDays: 0, brandsLowDays: 0, colorsBadDays: 0, automaticDays: 0 };
