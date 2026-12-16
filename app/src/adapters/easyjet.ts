import type { Booking, CheckInPrefs } from "../domain/types";
import type { AirlineAdapter, CheckInContext, CheckInResult } from "./types";

/**
 * STUB. Makes NO requests to easyJet. Automated check-in is blocked until
 * (a) easyJet's terms of use have been reviewed and (b) a lawyer has given an
 * opinion (docs/research.md §3.2, Appendix A item 2). Until then the job
 * runner routes easyJet bookings to ManualReminderAdapter.
 *
 * Intended flow once cleared (to be confirmed in the technical spike with the
 * founder's own bookings, never with customer data):
 *  1. Retrieve booking by PNR + lead-passenger surname.
 *  2. Read required travel-document (APIS) fields; if any are missing from the
 *     user's stored documents -> return failed/APIS_REQUIRED (not retryable) and
 *     send a reminder with a deep link instead.
 *  3. Accept the free allocated seat unless prefs say otherwise (never buy extras).
 *  4. Submit check-in for all passengers on this flight only.
 *  5. Fetch boarding passes and keep the BCBP strings byte-identical.
 *  6. Return { status: "checkedIn", bcbp, seats }. The runner then builds Wallet
 *     passes and notifies the user; on any error the runner falls back to the
 *     reminder flow well before the window closes (2h before departure).
 * Rate-limit to one attempt per booking per minute; stop after 3 failures.
 */
export class EasyJetAdapter implements AirlineAdapter {
  readonly id = "easyjet-stub";

  async checkIn(_booking: Booking, _prefs: CheckInPrefs, _ctx: CheckInContext): Promise<CheckInResult> {
    return {
      status: "notSupported",
      bcbp: [],
      seats: [],
      error: {
        code: "TOS_NOT_CLEARED",
        message: "easyJet automation disabled until terms of use and legal opinion are cleared",
        retryable: false,
      },
    };
  }
}
