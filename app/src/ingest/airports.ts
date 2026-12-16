/**
 * IATA airport -> IANA time zone for airports our wedge users fly from/to.
 * Unknown airports make ingestion ask the user instead of guessing a zone.
 * TODO: replace with a full dataset (e.g. OurAirports + tz lookup) before launch.
 */
export const AIRPORT_TZ: Record<string, string> = {
  // Switzerland & border airports
  ZRH: "Europe/Zurich", GVA: "Europe/Zurich", BRN: "Europe/Zurich", LUG: "Europe/Zurich",
  BSL: "Europe/Paris", MLH: "Europe/Paris", // EuroAirport is on French soil
  FMM: "Europe/Berlin", FDH: "Europe/Berlin",
  // Germany / Austria
  BER: "Europe/Berlin", MUC: "Europe/Berlin", FRA: "Europe/Berlin", DUS: "Europe/Berlin", HAM: "Europe/Berlin",
  STR: "Europe/Berlin", CGN: "Europe/Berlin", NUE: "Europe/Berlin", DTM: "Europe/Berlin", HHN: "Europe/Berlin",
  VIE: "Europe/Vienna", SZG: "Europe/Vienna", INN: "Europe/Vienna",
  // UK & Ireland
  LGW: "Europe/London", LTN: "Europe/London", STN: "Europe/London", LHR: "Europe/London", MAN: "Europe/London",
  BRS: "Europe/London", EDI: "Europe/London", LPL: "Europe/London", BFS: "Europe/London", DUB: "Europe/Dublin",
  // France / Benelux
  CDG: "Europe/Paris", ORY: "Europe/Paris", NCE: "Europe/Paris", LYS: "Europe/Paris", MRS: "Europe/Paris",
  BOD: "Europe/Paris", TLS: "Europe/Paris", NTE: "Europe/Paris", AMS: "Europe/Amsterdam", EIN: "Europe/Amsterdam",
  BRU: "Europe/Brussels", CRL: "Europe/Brussels", LUX: "Europe/Luxembourg",
  // Iberia & islands
  BCN: "Europe/Madrid", MAD: "Europe/Madrid", PMI: "Europe/Madrid", IBZ: "Europe/Madrid", AGP: "Europe/Madrid",
  ALC: "Europe/Madrid", VLC: "Europe/Madrid", SVQ: "Europe/Madrid", MAH: "Europe/Madrid",
  TFS: "Atlantic/Canary", LPA: "Atlantic/Canary", ACE: "Atlantic/Canary", FUE: "Atlantic/Canary",
  LIS: "Europe/Lisbon", OPO: "Europe/Lisbon", FAO: "Europe/Lisbon", FNC: "Atlantic/Madeira",
  // Italy / Malta
  FCO: "Europe/Rome", CIA: "Europe/Rome", MXP: "Europe/Rome", LIN: "Europe/Rome", BGY: "Europe/Rome",
  NAP: "Europe/Rome", VCE: "Europe/Rome", BLQ: "Europe/Rome", PSA: "Europe/Rome", CTA: "Europe/Rome",
  PMO: "Europe/Rome", BRI: "Europe/Rome", CAG: "Europe/Rome", OLB: "Europe/Rome", MLA: "Europe/Malta",
  // Central & Eastern Europe
  BUD: "Europe/Budapest", OTP: "Europe/Bucharest", CLJ: "Europe/Bucharest", SOF: "Europe/Sofia",
  WAW: "Europe/Warsaw", WMI: "Europe/Warsaw", KRK: "Europe/Warsaw", KTW: "Europe/Warsaw", GDN: "Europe/Warsaw",
  PRG: "Europe/Prague", BTS: "Europe/Bratislava", LJU: "Europe/Ljubljana", ZAG: "Europe/Zagreb",
  SPU: "Europe/Zagreb", DBV: "Europe/Zagreb", PUY: "Europe/Zagreb", BEG: "Europe/Belgrade", INI: "Europe/Belgrade",
  TIA: "Europe/Tirane", SKP: "Europe/Skopje", SJJ: "Europe/Sarajevo", TZL: "Europe/Sarajevo",
  PRN: "Europe/Belgrade", KIV: "Europe/Chisinau", VNO: "Europe/Vilnius", RIX: "Europe/Riga",
  // Greece, Cyprus, Turkey
  ATH: "Europe/Athens", SKG: "Europe/Athens", HER: "Europe/Athens", CHQ: "Europe/Athens", RHO: "Europe/Athens",
  CFU: "Europe/Athens", JTR: "Europe/Athens", JMK: "Europe/Athens", LCA: "Asia/Nicosia", PFO: "Asia/Nicosia",
  IST: "Europe/Istanbul", SAW: "Europe/Istanbul", AYT: "Europe/Istanbul",
  // Nordics
  CPH: "Europe/Copenhagen", ARN: "Europe/Stockholm", OSL: "Europe/Oslo", HEL: "Europe/Helsinki",
  // North Africa / Middle East (LCC leisure)
  RAK: "Africa/Casablanca", AGA: "Africa/Casablanca", HRG: "Africa/Cairo", SSH: "Africa/Cairo",
  TLV: "Asia/Jerusalem", AMM: "Asia/Amman", DXB: "Asia/Dubai", AUH: "Asia/Dubai",
};

export function airportTz(iata: string): string | undefined {
  return AIRPORT_TZ[iata.toUpperCase()];
}
