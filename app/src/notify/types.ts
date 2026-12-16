export type NotificationKind = "checkinOpen" | "checkinReminder" | "checkedIn" | "checkinFailed" | "useAirlineAutoCheckin";

export interface Notification {
  kind: NotificationKind;
  to: { email?: string; pushTokens?: string[] };
  subject: string;
  text: string;
  /** One-tap link (airline check-in page or our app). */
  deepLink?: string;
  /** Attachments such as .pkpass files (email only). */
  attachments?: Array<{ filename: string; contentType: string; content: Buffer }>;
  /** Idempotency key: the same reminder must never be sent twice (job retries). */
  dedupeKey: string;
}

export interface DeliveryResult {
  channel: "email" | "push";
  ok: boolean;
  id?: string;
  error?: string;
}

/** Email transport. Production: Resend (RESEND_API_KEY, verified sending domain). */
export interface EmailTransport {
  readonly channel: "email";
  send(n: Notification): Promise<DeliveryResult>;
}

/**
 * Push transport. Production options: Web Push (VAPID keys, works for an
 * installed PWA on iOS 16.4+) or APNs/FCM once there is a native app.
 */
export interface PushTransport {
  readonly channel: "push";
  send(n: Notification): Promise<DeliveryResult>;
}

/** Shape a Resend-backed transport would take; not implemented (no API key yet). */
export interface ResendTransportConfig {
  apiKey: string;
  /** e.g. "Checkin Pilot <alerts@checkinpilot.example>" on a domain verified in Resend. */
  from: string;
  replyTo?: string;
}
