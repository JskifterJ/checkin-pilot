// POST /api/waitlist — stores one signup as a private JSON blob.
// Env: BLOB_READ_WRITE_TOKEN (added by Vercel when a Blob store is connected),
//      STRIPE_PAYMENT_LINK (optional; when set, founding-member signups are sent to checkout).
import { put } from '@vercel/blob';
import { randomBytes } from 'node:crypto';

const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[a-z]{2,}$/i;
const FLIGHTS = new Set(['', '1-2', '3-5', '6-12', '13+']);
const PLANS = new Set(['founding', 'per-trip']);

function clean(value, max) {
  if (typeof value !== 'string') return '';
  // Strip control characters, collapse whitespace, cap the length.
  return value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

function readBody(req) {
  const body = req.body;
  if (body && typeof body === 'object' && !Buffer.isBuffer(body)) return body;
  const text = Buffer.isBuffer(body) ? body.toString('utf8') : typeof body === 'string' ? body : '';
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return Object.fromEntries(new URLSearchParams(text));
  }
}

function checkoutUrl(email) {
  const link = process.env.STRIPE_PAYMENT_LINK;
  if (!link) return null;
  try {
    const url = new URL(link);
    if (url.protocol !== 'https:') return null;
    url.searchParams.set('prefilled_email', email);
    return url.toString();
  } catch {
    return null;
  }
}

async function store(data) {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const base = { addRandomSuffix: false, contentType: 'application/json' };
  const json = JSON.stringify(data);
  try {
    const name = `signups/${stamp}-${randomBytes(6).toString('hex')}.json`;
    await put(name, json, { ...base, access: 'private' });
  } catch (err) {
    // Older @vercel/blob versions, or a store created as public, reject access:'private'.
    // Fall back to a public blob behind an unguessable 256-bit path.
    console.warn('waitlist: private put failed, using unguessable public path:', err?.message);
    const name = `signups/${stamp}-${randomBytes(32).toString('hex')}.json`;
    await put(name, json, { ...base, access: 'public' });
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  // The page posts JSON; a plain HTML form post (no JavaScript) gets redirects instead.
  const wantsJson = String(req.headers['content-type'] || '').includes('application/json');
  const fail = (status, error) =>
    wantsJson ? res.status(status).json({ ok: false, error }) : res.redirect(303, '/?signup=error#reserve');
  const succeed = (redirect) => {
    if (wantsJson) return res.status(200).json(redirect ? { ok: true, redirect } : { ok: true });
    return res.redirect(303, redirect || '/?signup=ok#reserve');
  };

  let body;
  try {
    body = readBody(req);
  } catch {
    return fail(400, 'Could not read the form.');
  }
  if (!body || typeof body !== 'object') return fail(400, 'Could not read the form.');

  // Honeypot: real visitors never see or fill this field. Pretend it worked, store nothing.
  if (clean(body.website, 200)) return succeed(null);

  const email = clean(body.email, 254).toLowerCase();
  if (!email || !EMAIL_RE.test(email)) return fail(400, 'Please enter a valid email address.');

  const flights = clean(body.flightsPerYear, 10);
  const plan = clean(body.plan, 20);
  const data = {
    email,
    homeAirport: clean(body.homeAirport, 60),
    airlines: clean(body.airlines, 200),
    flightsPerYear: FLIGHTS.has(flights) ? flights : '',
    plan: PLANS.has(plan) ? plan : 'founding',
    createdAt: new Date().toISOString(),
    source: clean(body.source, 120),
  };

  try {
    await store(data);
  } catch (err) {
    console.error('waitlist: could not store signup:', err?.message);
    return fail(500, 'We could not save your spot just now. Please try again in a minute.');
  }

  // The payment link is for the founding membership; pay-per-trip signups just join the list.
  return succeed(data.plan === 'founding' ? checkoutUrl(email) : null);
}
