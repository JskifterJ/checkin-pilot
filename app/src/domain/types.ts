/** IATA airline codes we model explicitly. Extend `AIRLINE_RULES` when adding one. */
export type AirlineCode = "U2" | "W6" | "FR" | "VY" | "LX" | "LH" | "WK";

export interface Passenger {
  firstName: string;
  lastName: string;
  /** Optional title as printed on the booking (MR, MS, MRS, ...). */
  title?: string;
}

export interface Flight {
  /** Normalised IATA flight number, e.g. "U2 1418" or "W6 2276". */
  flightNo: string;
  /** IATA airport codes. */
  from: string;
  to: string;
  /** Wall-clock departure time at the origin airport, ISO without offset: "2027-03-12T07:05". */
  departureLocal: string;
  /** IANA time zone of the origin airport, e.g. "Europe/Zurich". */
  departureTz: string;
}

export interface Booking {
  airline: AirlineCode;
  /** Airline booking reference (record locator), usually 6 characters. */
  pnr: string;
  /** Lead passenger surname, used by airlines to look the booking up. */
  lastName: string;
  passengers: Passenger[];
  flights: Flight[];
}

/** User preferences that influence check-in. */
export interface CheckInPrefs {
  /** True if the user bought a seat (Ryanair/Wizz open earlier then). */
  hasPaidSeat?: boolean;
  /** Accept the airline's free random seat rather than paying. Default true. */
  acceptRandomSeat?: boolean;
  seatPreference?: "window" | "aisle" | "any";
  contact: {
    email?: string;
    pushTokens?: string[];
  };
  locale?: string;
}
