// ---------------------------------------------------------------------------
// Checkin Pilot — page config. Change prices and launch date here, nowhere else.
// ---------------------------------------------------------------------------
const CONFIG = {
  currency: 'CHF',
  launch: 'early 2027',
  prices: {
    founding: 19, // one-time, first year, no auto-renewal
    regular: 39, // per year, planned price after launch
    perTrip: '3.90', // per trip
  },
  endpoint: '/api/waitlist',
  thanks: 'You’re on the list — we’ll email you when your founding spot is ready.',
};

(function () {
  // Fill prices and launch date from CONFIG (the HTML carries the same defaults for no-JS).
  document.querySelectorAll('[data-price]').forEach((el) => {
    const value = CONFIG.prices[el.dataset.price];
    if (value != null) el.textContent = `${CONFIG.currency} ${value}`;
  });
  document.querySelectorAll('[data-launch]').forEach((el) => {
    el.textContent = CONFIG.launch;
  });

  const form = document.getElementById('waitlist');
  const thanks = document.getElementById('thanks');
  if (!form || !thanks) return;

  const status = document.getElementById('form-status');
  const button = form.querySelector('button[type="submit"]');
  const email = form.elements.email;
  const buttonLabels = { founding: 'Reserve founding spot', 'per-trip': 'Join the waitlist' };

  function syncButton() {
    button.textContent = buttonLabels[form.elements.plan.value] || buttonLabels.founding;
  }
  form.querySelectorAll('input[name="plan"]').forEach((r) => r.addEventListener('change', syncButton));

  // Pricing buttons preselect the matching plan in the form.
  document.querySelectorAll('a[data-plan]').forEach((link) => {
    link.addEventListener('click', () => {
      const radio = form.querySelector(`input[name="plan"][value="${link.dataset.plan}"]`);
      if (radio) radio.checked = true;
      syncButton();
    });
  });

  function setStatus(message, isError) {
    status.textContent = message;
    status.classList.toggle('status--error', Boolean(isError));
  }

  function showThanks() {
    form.hidden = true;
    thanks.hidden = false;
    thanks.querySelector('h3').textContent = CONFIG.thanks;
    thanks.focus();
  }

  // Result of a plain form post (no JavaScript at submit time) comes back as ?signup=ok|error.
  const result = new URLSearchParams(location.search).get('signup');
  if (result === 'ok') showThanks();
  if (result === 'error') setStatus('That didn’t go through. Please check your email address and try again.', true);

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const address = email.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(address)) {
      email.setAttribute('aria-invalid', 'true');
      setStatus('Please enter a valid email address.', true);
      email.focus();
      return;
    }
    email.removeAttribute('aria-invalid');

    const payload = {
      email: address,
      plan: form.elements.plan.value,
      homeAirport: form.elements.homeAirport.value,
      airlines: form.elements.airlines.value,
      flightsPerYear: form.elements.flightsPerYear.value,
      website: form.elements.website.value, // honeypot
      source: document.referrer ? new URL(document.referrer).hostname : '',
    };

    const label = button.textContent;
    button.disabled = true;
    button.textContent = 'Reserving…';
    setStatus('');

    try {
      const response = await fetch(CONFIG.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
      if (data.redirect) {
        setStatus('Taking you to secure checkout…');
        location.assign(data.redirect);
        return;
      }
      showThanks();
    } catch (error) {
      const offline = error instanceof TypeError;
      setStatus(offline ? 'Couldn’t reach the server. Check your connection and try again.' : error.message, true);
      button.disabled = false;
      button.textContent = label;
    }
  });
})();
