/* Checkin Pilot — /check-in-times/ calculator. Vanilla JS, no build step.
 *
 * ALL airline facts on this page live in the AIRLINES object below.
 * Source: docs/research.md §2.1–2.2. Last checked 2026-12.
 * Where research is unclear or sources conflict, the text says so — do not "tidy" that away.
 * The static table in index.html mirrors this object (for crawlers and no-JS readers):
 * if you change a value here, change the matching table row too.
 *
 * Shape:
 *   opens[]      one entry per fare/seat case; hours = hours before departure (null = no fixed offset)
 *   closesMin    minutes before departure when ONLINE check-in closes (null = not in our data)
 *   auto.status  'yes' (free, by the airline) | 'paid' | 'no' | 'notfound' (we found none) | 'unknown'
 *   fee.level    'free' | 'fee' | 'conflict' | 'unknown'
 *   source       primary source URL; sources[] = every source used for that airline
 */
var LAST_CHECKED = '2026-12';

var LH_GROUP = 'https://business.lufthansagroup.com/ch/en/program/experts/at-the-airport/check-in';

var AIRLINES = [
  {
    id: 'swiss', name: 'SWISS',
    auto: {
      status: 'yes',
      text: 'Yes, free. SWISS checks you in itself and e-mails the boarding pass. Not available from Dubrovnik, Nis, Pula, Split, Tirana or Toulon. If data is missing, you are notified about 16–20h before departure.',
      action: 'Turn on SWISS’s free automatic check-in',
      link: 'https://www.swiss.com/ch/en/fly/check-in/online-check-in'
    },
    opens: [{ label: 'All fares', hours: 23 }],
    opensText: '23h before departure',
    closesMin: null, closesText: 'Not in our data (desk times vary by airport)',
    fee: { level: 'free', text: 'Free' },
    notes: [],
    source: 'https://www.swiss.com/ch/en/fly/check-in/online-check-in',
    sources: [
      { label: 'SWISS', url: 'https://www.swiss.com/ch/en/fly/check-in/online-check-in' },
      { label: 'SWISS previous-day check-in', url: 'https://www.swiss.com/ch/en/fly/check-in/previous-day-check-in' }
    ]
  },
  {
    id: 'lufthansa', name: 'Lufthansa',
    auto: {
      status: 'yes',
      text: 'Yes, free, on Schengen flights only. Register via the link in your booking confirmation (automatic for some profiles). The pass arrives by SMS or e-mail about 23h before departure.',
      action: 'Turn on Lufthansa’s free automatic check-in (Schengen)',
      link: 'https://www.lufthansa.com/ch/en/automatic-check-in'
    },
    opens: [{ label: 'All fares', hours: 23 }],
    opensText: '23h before departure',
    closesMin: null, closesText: 'Not in our data',
    fee: { level: 'free', text: 'Free' },
    notes: [{ text: 'Also applies to Lufthansa-booked flights of the group.' }],
    source: 'https://www.lufthansa.com/ch/en/automatic-check-in',
    sources: [{ label: 'Lufthansa', url: 'https://www.lufthansa.com/ch/en/automatic-check-in' }]
  },
  {
    id: 'austrian', name: 'Austrian',
    auto: { status: 'unknown', text: 'Not confirmed. Automation exists at Lufthansa Group level, but we could not confirm it for Austrian.' },
    opens: [{ label: 'All fares', hours: 47 }],
    opensText: '47h before departure',
    closesMin: null, closesText: 'Not in our data',
    fee: { level: 'free', text: 'Free' },
    notes: [],
    source: 'https://www.austrian.com/al/en/faq-check-in',
    sources: [
      { label: 'Austrian FAQ', url: 'https://www.austrian.com/al/en/faq-check-in' },
      { label: 'Lufthansa Group', url: LH_GROUP }
    ]
  },
  {
    id: 'brussels', name: 'Brussels Airlines',
    auto: { status: 'unknown', text: 'Not confirmed.' },
    opens: [{ label: 'All fares', hours: 24 }],
    opensText: '24h before departure',
    closesMin: null, closesText: 'Not in our data',
    fee: { level: 'free', text: 'Free' },
    notes: [],
    source: LH_GROUP,
    sources: [{ label: 'Lufthansa Group', url: LH_GROUP }]
  },
  {
    id: 'eurowings', name: 'Eurowings',
    auto: { status: 'unknown', text: 'Not confirmed.' },
    opens: [{ label: 'All fares', hours: 72 }],
    opensText: '72h before departure',
    closesMin: null, closesText: 'Not in our data',
    fee: { level: 'unknown', text: 'Not checked' },
    notes: [],
    source: LH_GROUP,
    sources: [{ label: 'Lufthansa Group', url: LH_GROUP }]
  },
  {
    id: 'edelweiss', name: 'Edelweiss',
    auto: { status: 'notfound', text: 'No feature of its own found. LX-numbered flights use SWISS check-in, which is automatic.' },
    opens: [
      { label: '23h (Edelweiss’s own page)', hours: 23 },
      { label: '30h (Lufthansa Group page)', hours: 30 }
    ],
    opensText: '23h before departure (the Lufthansa Group page says 30h)',
    opensNote: 'Sources disagree: Edelweiss says 23h, the Lufthansa Group page says 30h.',
    closesMin: 60, closesText: '1h before departure',
    fee: { level: 'free', text: 'Free' },
    notes: [],
    source: 'https://www.flyedelweiss.com/fr/en/fly/at-the-airport/check-in/online-check-in.html',
    sources: [
      { label: 'Edelweiss', url: 'https://www.flyedelweiss.com/fr/en/fly/at-the-airport/check-in/online-check-in.html' },
      { label: 'Lufthansa Group', url: LH_GROUP }
    ]
  },
  {
    id: 'klm-airfrance', name: 'KLM / Air France',
    auto: { status: 'no', text: 'No. The boarding pass is delivered automatically, but only once you have checked in yourself.' },
    opens: [
      { label: 'Most flights', hours: 30 },
      { label: 'US flights', hours: 24 }
    ],
    opensText: '30h before departure (24h for US flights)',
    closesMin: null, closesText: 'Not in our data',
    fee: { level: 'free', text: 'Free' },
    notes: [],
    source: 'https://www.klm.com/information/airport/check-in-times',
    sources: [
      { label: 'KLM', url: 'https://www.klm.com/information/airport/check-in-times' },
      { label: 'Air France', url: 'https://wwws.airfrance.fr/en/information/aeroport/enregistrement' }
    ]
  },
  {
    id: 'ba', name: 'British Airways',
    auto: { status: 'notfound', text: 'None found.' },
    opens: [{ label: 'All fares', hours: 24 }],
    opensText: '24h before departure',
    closesMin: null, closesText: 'Not in our data',
    fee: { level: 'free', text: 'Free' },
    notes: [],
    source: 'https://www.britishairways.com/content/information/checking-in-and-boarding/checking-in',
    sources: [{ label: 'British Airways', url: 'https://www.britishairways.com/content/information/checking-in-and-boarding/checking-in' }]
  },
  {
    id: 'sas', name: 'SAS',
    auto: { status: 'notfound', text: 'None found.' },
    opens: [{ label: 'All fares', hours: 30 }],
    opensText: '30h before departure',
    closesMin: 60, closesText: '1h before departure',
    fee: { level: 'free', text: 'Free' },
    notes: [],
    source: 'https://www.flysas.com/ie-en/travel-info/check-in-boarding',
    sources: [{ label: 'SAS', url: 'https://www.flysas.com/ie-en/travel-info/check-in-boarding' }]
  },
  {
    id: 'tap', name: 'TAP Air Portugal',
    auto: { status: 'notfound', text: 'None found.' },
    opens: [
      { label: 'Most flights', hours: 36 },
      { label: 'USA flights', hours: 24 }
    ],
    opensText: '36h before departure (24h for USA flights)',
    closesMin: null, closesText: 'Online closing time not in our data',
    deskText: 'Desks close 45 min before departure (60 min for intercontinental flights) at Lisbon and Porto.',
    fee: { level: 'free', text: 'Free' },
    notes: [],
    source: 'https://www.flytap.com/en-pt/check-in',
    sources: [
      { label: 'TAP', url: 'https://www.flytap.com/en-pt/check-in' },
      { label: 'Airadvisor', url: 'https://airadvisor.com/en/airline-check-in/tap-air-portugal' }
    ]
  },
  {
    id: 'vueling', name: 'Vueling',
    auto: { status: 'notfound', text: 'None found.' },
    opens: [
      { label: 'Basic / “Fly Light”, no paid seat', hours: 24 },
      { label: 'Basic / “Fly Light” with a paid seat', hours: 15 * 24 },
      { label: 'Club', hours: 7 * 24 },
      { label: 'Fly / Fly Grande', hours: null, text: 'Right after booking' }
    ],
    opensText: 'Depends on fare. Basic / “Fly Light”: 24h (15 days with a paid seat). Fly / Fly Grande: right after booking. Club: 7 days.',
    closesMin: 50, closesText: '50 min before departure (official, with exceptions)',
    fee: { level: 'unknown', text: 'Not checked' },
    notes: [],
    source: 'https://www.vueling.com/en/blog-professionals/vueling-agencies/online-check-in/',
    sources: [{ label: 'Vueling Professionals', url: 'https://www.vueling.com/en/blog-professionals/vueling-agencies/online-check-in/' }]
  },
  {
    id: 'easyjet', name: 'easyJet',
    auto: { status: 'no', text: 'No. Some online travel agents offer it for bookings made through them.' },
    opens: [{ label: 'All fares', hours: 30 * 24 }],
    opensText: '30 days before departure',
    closesMin: 120, closesText: '2h before departure',
    deskText: 'Bag drop / check-in desk closes 50 min before departure — as shown on an easyJet Switzerland booking we saw on 2026-12-16.',
    fee: {
      level: 'conflict',
      text: 'Sources conflict. The Points Guy says check-in at the desk is free. A 2022 Consumer Council chart lists £55, with a free option if you can’t check in online.'
    },
    notes: [],
    source: 'https://www.easyjet.com/en/help/preparing-to-fly/online-checkin',
    sources: [
      { label: 'easyJet', url: 'https://www.easyjet.com/en/help/preparing-to-fly/online-checkin' },
      { label: 'The Points Guy', url: 'https://thepointsguy.com/airline/everything-you-need-to-know-about-flying-easyjet' },
      { label: 'Consumer Council 2022 (PDF)', url: 'https://www.consumercouncil.org.uk/sites/default/files/2022-04/Airline_Additiona_Charges_2022.pdf' }
    ]
  },
  {
    id: 'ryanair', name: 'Ryanair',
    auto: { status: 'no', text: 'No. You check in yourself.' },
    opens: [
      { label: 'Random seat (no paid seat)', hours: 24 },
      { label: 'With a paid seat', hours: 60 * 24 }
    ],
    opensText: '24h before departure with a random seat. 60 days with a paid seat.',
    closesMin: 120, closesText: '2h before departure',
    deskText: 'Desk officially closes 40 min before departure. One low-quality source claims 60 min from Nov 2026; that is unverified.',
    fee: { level: 'fee', text: '€/£55 per passenger, per flight (€30 from Spain, €40 from Austria)' },
    notes: [
      {
        text: 'Austria: the Supreme Court (ruling published June 2026) held the €55 check-in fee unlawful. Whether Ryanair has changed its practice outside Austria is not confirmed.',
        url: 'https://vki.at/system/files/2026-06/2026-06-29_PA_Ryanair.pdf', urlLabel: 'VKI (PDF)'
      }
    ],
    source: 'https://help.ryanair.com/hc/en-me/articles/12888949622417-When-can-I-check-in',
    sources: [
      { label: 'Ryanair fees', url: 'https://www.ryanair.com/content/ryanair/ie/en/useful-info/help-centre/fees.tab-content.html' },
      { label: 'Ryanair: when can I check in', url: 'https://help.ryanair.com/hc/en-me/articles/12888949622417-When-can-I-check-in' }
    ]
  },
  {
    id: 'wizz', name: 'Wizz Air',
    auto: {
      status: 'paid',
      text: 'Yes, as a paid add-on (“Auto Check-in”, from about €1.50 per passenger per flight; included in WIZZ Plus). AirHelp says it runs 50h before departure.',
      action: 'See Wizz Air’s check-in help',
      link: 'https://ssr-weu2.wizzair.com/en-gb/help-centre/check-in-and-boarding/check-in/check-in-process'
    },
    opens: [
      { label: 'Random seat (no paid seat)', hours: 24 },
      { label: 'With a paid seat', hours: 30 * 24 }
    ],
    opensText: '24h before departure with a random seat. 30 days with a paid seat.',
    closesMin: 180, closesText: '3h before departure',
    fee: { level: 'fee', text: 'About €30–50 at the desk (about €13 if pre-booked). Sources vary.' },
    notes: [],
    source: 'https://ssr-weu2.wizzair.com/en-gb/help-centre/check-in-and-boarding/check-in/check-in-process',
    sources: [
      { label: 'Wizz Air help', url: 'https://ssr-weu2.wizzair.com/en-gb/help-centre/check-in-and-boarding/check-in/check-in-process' },
      { label: 'Breaking Travel News', url: 'https://www.breakingtravelnews.com/news/article/wizz-air-launches-auto-check-in-service' },
      { label: 'Europakonsument', url: 'https://europakonsument.at/en/page/tips-check-wizz-air' },
      { label: 'AirHelp', url: 'https://www.airhelp.co.uk/airlines/wizz-air/online-check-in/' }
    ]
  }
];

/* ------------------------------------------------------------------ *
 * Time maths. Everything is "floating" local time at the departure
 * airport: we store wall-clock values as if they were UTC so that the
 * browser's own time zone and DST never shift the result.
 * ------------------------------------------------------------------ */
var HOUR = 3600000, MIN = 60000;

function parseLocal(value) { // 'YYYY-MM-DDTHH:MM' -> floating ms, or null
  var m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value || '');
  if (!m) return null;
  var t = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  return isNaN(t) ? null : t;
}
function nowFloating() { // the device's current wall-clock time as floating ms
  var d = new Date();
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds());
}
function pad(n) { return (n < 10 ? '0' : '') + n; }
var DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function fmtDate(t) {
  var d = new Date(t);
  return DAYS[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear();
}
function fmtTime(t) { var d = new Date(t); return pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()); }
function fmtOffsetHours(h) { // 24 -> '24h', 720 -> '30 days'
  return (h >= 168 && h % 24 === 0) ? (h / 24) + ' days' : h + 'h';
}
function fmtOffsetMin(m) { return m % 60 === 0 ? (m / 60) + 'h' : m + ' min'; }
function fmtSpan(ms) { // countdown text: '3 days 4h 12 min'
  var mins = Math.max(0, Math.floor(ms / MIN));
  var d = Math.floor(mins / 1440), h = Math.floor((mins % 1440) / 60), m = mins % 60;
  var parts = [];
  if (d) parts.push(d + (d === 1 ? ' day' : ' days'));
  if (h) parts.push(h + 'h');
  if (!d && (m || !h)) parts.push(m + ' min');
  else if (d && !h && m) parts.push(m + ' min');
  return parts.join(' ');
}

function findAirline(id) {
  for (var i = 0; i < AIRLINES.length; i++) if (AIRLINES[i].id === id) return AIRLINES[i];
  return null;
}

/* Returns the window for one airline + fare case + departure (floating ms). */
function computeWindow(airline, variantIndex, dep) {
  var v = airline.opens[variantIndex] || airline.opens[0];
  return {
    airline: airline, variant: v, dep: dep,
    opensAt: v.hours == null ? null : dep - v.hours * HOUR,
    closesAt: airline.closesMin == null ? null : dep - airline.closesMin * MIN
  };
}

/* ------------------------------------------------------------------ *
 * .ics (RFC 5545). Built in the browser; nothing is uploaded.
 * DTSTART is a floating local time (no Z, no TZID), matching the page.
 * Alarm 1 fires when check-in opens. Alarm 2 fires 2h before ONLINE
 * check-in closes (only when we know the closing time).
 * ------------------------------------------------------------------ */
function icsStamp(t, utc) {
  var d = new Date(t);
  return d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()) + 'T' +
    pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + pad(d.getUTCSeconds()) + (utc ? 'Z' : '');
}
function icsText(s) {
  return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}
function icsDuration(ms) { // positive offset after DTSTART -> 'P1DT2H30M'
  var mins = Math.round(ms / MIN);
  var d = Math.floor(mins / 1440), h = Math.floor((mins % 1440) / 60), m = mins % 60;
  var out = 'P' + (d ? d + 'D' : '');
  if (h || m || !d) out += 'T' + (h ? h + 'H' : '') + (m || !h ? m + 'M' : '');
  return out;
}
function utf8Len(ch) {
  var c = ch.codePointAt(0);
  return c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4;
}
function icsFold(line) { // max 75 octets per line, continuation lines start with a space
  var out = '', len = 0;
  Array.from(line).forEach(function (ch) {
    var n = utf8Len(ch);
    if (len + n > 75) { out += '\r\n '; len = 1; }
    out += ch; len += n;
  });
  return out;
}
function buildIcs(win, stampMs) {
  if (win.opensAt == null) return null;
  var a = win.airline;
  var desc = [
    'Online check-in for your ' + a.name + ' flight opens now (' + fmtOffsetHours(win.variant.hours) + ' before departure' +
      (a.opens.length > 1 ? ', ' + win.variant.label : '') + ').',
    'Departure: ' + fmtDate(win.dep) + ', ' + fmtTime(win.dep) + ' (departure airport local time).',
    win.closesAt != null
      ? 'Online check-in closes: ' + fmtDate(win.closesAt) + ', ' + fmtTime(win.closesAt) + ' (' + fmtOffsetMin(a.closesMin) + ' before departure).'
      : 'Online closing time: not in our data, check with the airline.',
    'Airport check-in fee: ' + a.fee.text,
    'Source: ' + a.source + ' (last checked ' + LAST_CHECKED + ').',
    'Rules change; check your airline before you fly. Not affiliated with any airline.'
  ].join('\n');

  var L = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Checkin Pilot//Check-in times//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    'UID:' + a.id + '-' + icsStamp(win.dep) + '-' + win.variant.hours + 'h@checkin-pilot.vercel.app',
    'DTSTAMP:' + icsStamp(stampMs == null ? Date.now() : stampMs, true),
    'DTSTART:' + icsStamp(win.opensAt),
    'DTEND:' + icsStamp(win.opensAt + 15 * MIN),
    'SUMMARY:' + icsText('Check in now: ' + a.name + ' online check-in opens'),
    'DESCRIPTION:' + icsText(desc),
    'URL:' + a.source,
    'TRANSP:TRANSPARENT',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'DESCRIPTION:' + icsText(a.name + ' online check-in is open. Check in now.'),
    'TRIGGER:PT0S',
    'END:VALARM'
  ];
  var lastCall = win.closesAt == null ? null : win.closesAt - 2 * HOUR;
  if (lastCall != null && lastCall > win.opensAt) {
    L.push(
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      'DESCRIPTION:' + icsText(a.name + ' online check-in closes in 2 hours (at ' + fmtTime(win.closesAt) + '). Check in now.'),
      'TRIGGER;RELATED=START:' + icsDuration(lastCall - win.opensAt),
      'END:VALARM'
    );
  }
  L.push('END:VEVENT', 'END:VCALENDAR');
  return L.map(icsFold).join('\r\n') + '\r\n';
}

/* Exposed for testing in the console / headless browser. */
if (typeof window !== 'undefined') {
  window.CheckinTimes = {
    AIRLINES: AIRLINES, LAST_CHECKED: LAST_CHECKED,
    parseLocal: parseLocal, computeWindow: computeWindow, buildIcs: buildIcs, findAirline: findAirline
  };
}

/* ------------------------------------------------------------------ *
 * UI
 * ------------------------------------------------------------------ */
if (typeof document !== 'undefined') (function () {
  var form = document.getElementById('calc');
  if (!form) return;
  var selAirline = document.getElementById('airline');
  var selFare = document.getElementById('fare');
  var fareField = document.getElementById('fare-field');
  var inDep = document.getElementById('departure');
  var out = document.getElementById('result');
  var current = null, timer = null;

  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    for (var k in attrs || {}) {
      if (k === 'text') n.textContent = attrs[k];
      else if (k === 'class') n.className = attrs[k];
      else n.setAttribute(k, attrs[k]);
    }
    (kids || []).forEach(function (c) { if (c) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  function ext(label, url) { return el('a', { href: url, rel: 'noopener', target: '_blank', text: label }); }

  AIRLINES.forEach(function (a) { selAirline.appendChild(el('option', { value: a.id, text: a.name })); });

  function fillFares() {
    var a = findAirline(selAirline.value);
    selFare.textContent = '';
    if (!a) { fareField.hidden = true; return; }
    a.opens.forEach(function (v, i) {
      var label = v.hours == null ? v.label + ' — ' + v.text.toLowerCase()
        : (/^\d/.test(v.label) ? v.label : v.label + ' — opens ' + fmtOffsetHours(v.hours) + ' before');
      selFare.appendChild(el('option', { value: i, text: label }));
    });
    fareField.hidden = a.opens.length < 2;
  }

  function field(label, value, sub, cls) {
    return el('div', { class: 'win__row' + (cls ? ' ' + cls : '') }, [
      el('dt', { text: label }),
      el('dd', {}, [el('span', { class: 'win__big', text: value }), sub ? el('span', { class: 'win__sub', text: sub }) : null])
    ]);
  }

  function countdownText(win) {
    var now = nowFloating();
    if (now >= win.dep) return 'This departure time is in the past.';
    if (win.opensAt == null) return 'Open as soon as you have booked.';
    if (now < win.opensAt) return 'Opens in ' + fmtSpan(win.opensAt - now);
    if (win.closesAt != null && now >= win.closesAt) return 'Online check-in has closed.';
    return 'Open now — opened ' + fmtSpan(now - win.opensAt) + ' ago';
  }

  function render() {
    var a = findAirline(selAirline.value);
    var dep = parseLocal(inDep.value);
    clearInterval(timer);
    out.textContent = '';
    current = null;
    if (!a || dep == null) {
      out.appendChild(el('div', { class: 'pass pass--flat pass--empty' }, [
        el('div', { class: 'pass__head' }, [el('span', { class: 'pass__brand', text: 'CHECKIN PILOT' }), el('span', { class: 'pass__kind', text: 'CHECK-IN WINDOW' })]),
        el('p', { class: 'win__empty', text: 'Pick an airline and enter your departure date and time to see when online check-in opens and closes.' })
      ]));
      return;
    }
    var win = current = computeWindow(a, +selFare.value || 0, dep);
    var count = el('span', { class: 'win__count', role: 'status', text: countdownText(win) });

    var rows = el('dl', { class: 'win' }, [
      win.opensAt != null
        ? field('Online check-in opens', fmtDate(win.opensAt) + ' · ' + fmtTime(win.opensAt), fmtOffsetHours(win.variant.hours) + ' before departure', 'win__row--hot')
        : field('Online check-in opens', win.variant.text, 'No fixed time before departure for this fare', 'win__row--hot'),
      win.closesAt != null
        ? field('Online check-in closes', fmtDate(win.closesAt) + ' · ' + fmtTime(win.closesAt), a.closesText)
        : field('Online check-in closes', 'Not in our data', 'Check with ' + a.name + (/\((.+)\)/.test(a.closesText) ? ' (' + /\((.+)\)/.exec(a.closesText)[1] + ')' : '')),
      field('Airport check-in fee', a.fee.level === 'conflict' ? 'Sources conflict' : a.fee.level === 'unknown' ? 'Not checked' : a.fee.level === 'free' ? 'Free' : a.fee.text,
        a.fee.level === 'conflict' ? a.fee.text.replace(/^Sources conflict\.\s*/, '') : a.fee.level === 'unknown' ? 'We have not verified this. Check with ' + a.name + '.' : null)
    ]);
    rows.firstChild.lastChild.appendChild(count);
    if (a.deskText) rows.appendChild(field('Desk / bag drop', a.deskText, null, 'win__row--text'));

    var autoCls = a.auto.status === 'yes' ? 'auto auto--yes' : a.auto.status === 'paid' ? 'auto auto--paid' : 'auto';
    var autoHead = a.auto.status === 'yes' ? 'You may not need a reminder'
      : a.auto.status === 'paid' ? 'Automatic check-in: paid add-on'
      : a.auto.status === 'unknown' ? 'Automatic check-in: not confirmed'
      : a.auto.status === 'notfound' ? 'Automatic check-in: none found' : 'Automatic check-in: no';
    var auto = el('div', { class: autoCls }, [
      el('p', { class: 'auto__head', text: autoHead }),
      el('p', { class: 'auto__text', text: a.auto.text }),
      a.auto.link ? el('p', { class: 'auto__link' }, [ext(a.auto.action + ' →', a.auto.link)]) : null
    ]);

    var btn = el('button', { type: 'button', class: 'btn btn--big btn--block', id: 'ics-btn', text: 'Add reminder to calendar' });
    var hasLast = win.closesAt != null && win.opensAt != null && win.closesAt - 2 * HOUR > win.opensAt;
    var btnNote;
    if (win.opensAt == null) {
      btn.disabled = true; btn.classList.add('btn--off');
      btnNote = 'No reminder needed for this fare: check-in opens right after booking.';
    } else {
      btnNote = 'Downloads an .ics file with an alert when check-in opens' +
        (hasLast ? ' and a second alert 2h before online check-in closes.' : '. We don’t have this airline’s online closing time, so there is no second alert.') +
        ' The file is made in your browser; nothing you enter leaves it.';
      btn.addEventListener('click', function () { download(win); });
    }

    var extras = [];
    if (a.opensNote) extras.push(el('li', { text: a.opensNote }));
    a.notes.forEach(function (n) { extras.push(el('li', {}, [n.text + ' ', n.url ? ext(n.urlLabel, n.url) : null])); });
    var src = el('p', { class: 'win__src' }, ['Sources: ']);
    a.sources.forEach(function (s, i) { if (i) src.appendChild(document.createTextNode(' · ')); src.appendChild(ext(s.label, s.url)); });
    src.appendChild(document.createTextNode(' · last checked ' + LAST_CHECKED));

    out.appendChild(el('div', { class: 'pass pass--flat' }, [
      el('div', { class: 'pass__head' }, [el('span', { class: 'pass__brand', text: 'CHECKIN PILOT' }), el('span', { class: 'pass__kind', text: 'CHECK-IN WINDOW' })]),
      el('div', { class: 'win__title' }, [
        el('span', { class: 'win__airline', text: a.name }),
        el('span', { class: 'win__dep', text: 'Departs ' + fmtDate(dep) + ' · ' + fmtTime(dep) + ' local' })
      ]),
      rows,
      extras.length ? el('ul', { class: 'win__notes' }, extras) : null,
      el('div', { class: 'pass__tear' }),
      el('div', { class: 'pass__stub pass__stub--tool' }, [auto, btn, el('p', { class: 'win__fine', text: btnNote }), src])
    ]));

    timer = setInterval(function () { count.textContent = countdownText(win); }, 20000);
  }

  function download(win) {
    var ics = buildIcs(win);
    if (!ics) return;
    var url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
    var a = el('a', { href: url, download: 'check-in-' + win.airline.id + '-' + new Date(win.dep).toISOString().slice(0, 10) + '.ics' });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  selAirline.addEventListener('change', function () { fillFares(); render(); });
  selFare.addEventListener('change', render);
  inDep.addEventListener('input', render);
  inDep.addEventListener('change', render);
  form.addEventListener('submit', function (e) { e.preventDefault(); render(); });

  window.CheckinTimes.current = function () { return current; };
  fillFares();
  render();
})();
