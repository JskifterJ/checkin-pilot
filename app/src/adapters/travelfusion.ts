/**
 * DESIGN ONLY: Travelfusion tfOnlineCheckin as a contracted check-in
 * processor (docs/research.md §1.1, §3.1 option 1). No implementation, no
 * credentials, no contact made. Field names are our own abstraction; map them
 * to the real XML API (xmldocs.travelfusion.com, "tf-online-checkin-api-specification")
 * once the founder has requested terms and access.
 *
 * Expected shape: asynchronous. We submit a check-in request when the window
 * opens; Travelfusion may ask for APIS data, then reports success/failure via
 * webhook (or polling) with IATA-compliant boarding passes.
 */
import type { Booking, CheckInPrefs } from "../domain/types";
import type { AirlineAdapter } from "./types";

export interface TravelfusionConfig {
  /** Issued by Travelfusion after contract; never committed. */
  loginId: string;
  endpoint: string;
  /** Shared secret to verify webhook callbacks. */
  webhookSecret: string;
}

export interface TravelfusionTravellerDocument {
  passengerIndex: number;
  documentType: "passport" | "idCard";
  number: string;
  issuingCountry: string;
  nationality: string;
  expiryDate: string;
  dateOfBirth: string;
}

export interface TravelfusionCheckinRequest {
  airline: Booking["airline"];
  pnr: string;
  lastName: string;
  flightIndex: number;
  documents?: TravelfusionTravellerDocument[];
  seatPreference?: CheckInPrefs["seatPreference"];
  /** Our job id, echoed back in the webhook for idempotency. */
  clientReference: string;
}

export type TravelfusionCheckinState =
  | { state: "pending"; providerRef: string }
  | { state: "needsApis"; providerRef: string; requiredFields: string[] }
  | { state: "succeeded"; providerRef: string; bcbp: string[]; seats: Array<{ passenger: string; seat: string }> }
  | { state: "failed"; providerRef: string; reason: string; retryable: boolean };

export interface TravelfusionClient {
  /** Which airlines/routes Travelfusion can check in, cached daily. */
  supportedAirlines(): Promise<string[]>;
  submitCheckin(req: TravelfusionCheckinRequest): Promise<TravelfusionCheckinState>;
  getCheckinStatus(providerRef: string): Promise<TravelfusionCheckinState>;
  /** Verifies and parses an inbound webhook body; throws on bad signature. */
  parseWebhook(rawBody: string, signatureHeader: string): TravelfusionCheckinState & { clientReference: string };
}

/**
 * The adapter would wrap TravelfusionClient: checkIn() submits and returns
 * status "tooEarly"/"failed"/"checkedIn" synchronously only when the provider
 * answers synchronously; otherwise the job runner persists `providerRef` and
 * completes the job from the webhook.
 */
export interface TravelfusionAdapter extends AirlineAdapter {
  readonly id: "travelfusion";
  completeFromWebhook(rawBody: string, signatureHeader: string): Promise<void>;
}
