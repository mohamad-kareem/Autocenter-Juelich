// The company that issues purchase contracts (header, bank details, tax numbers).
// Change these values once here – contract form, PDF and e-mails use them.

export const COMPANY = {
  key: "ac",
  name: "Autocenter Jülich",
  owner: "Jibrail Alawie",
  street: "Rudolf-Diesel-Str. 5",
  zip: "52428",
  city: "Jülich",
  phone: "02461 9163780",
  email: "info@autocenter-juelich.de",
  web: "www.autocenter-juelich.de",
  taxNumber: "213/5000/3510",
  vatId: "DE317574583",
  bank: {
    holder: "Jibrail Alawie",
    name: "Commerzbank",
    iban: "DE42 3904 0013 0446 9508 00",
    bic: "COBADEFFXXX",
  },
};

export const companyLine = `${COMPANY.name} · ${COMPANY.street} · ${COMPANY.zip} ${COMPANY.city}`;
