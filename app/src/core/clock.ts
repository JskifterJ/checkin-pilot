/**
 * The current time, overridable with CHECKIN_PILOT_NOW (any ISO 8601 instant,
 * e.g. "2027-05-13T07:06:00+02:00"). Used by the demo and tests to fast-forward
 * to the moment check-in opens.
 */
export function resolveNow(env: NodeJS.ProcessEnv = process.env): () => Date {
  const fixed = env.CHECKIN_PILOT_NOW;
  if (!fixed) return () => new Date();
  const t = Date.parse(fixed);
  if (Number.isNaN(t)) throw new Error(`CHECKIN_PILOT_NOW is not a valid ISO date: "${fixed}"`);
  return () => new Date(t);
}
