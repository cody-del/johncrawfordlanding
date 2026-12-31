// GA4 (G-H1RC8T47T3) runs only on the live go. host after Performance consent (see the <head> snippet).
// Every GA4 event names send_to so it never reaches the Google Ads tag on the same page.
const GA4_ID = 'G-H1RC8T47T3';
const GA4_HOST = 'go.johncrawfordcompany.com';
// phone_click for every tap-to-call link, in the capture phase so a handler that stops the click can't hide it.
document.addEventListener('click', event => {
  const link = event.target.closest?.('a[href^="tel:"]');
  if (!link || location.hostname !== GA4_HOST) return;
  try {
    if (typeof gtag === 'function') gtag('event', 'phone_click', { send_to: GA4_ID, link_url: link.getAttribute('href'), link_text: link.textContent.replace(/\s+/g, ' ').trim().slice(0, 100) });
  } catch {}
}, true);

const menuToggle = document.querySelector('.menu-toggle');
const navigation = document.querySelector('.main-navigation');
const dropdowns = [...document.querySelectorAll('.nav-dropdown')];

if (menuToggle && navigation) {
function closeMenus(restoreFocus = false) {
  navigation.classList.remove('is-open');
  menuToggle.setAttribute('aria-expanded', 'false');
  dropdowns.forEach(dropdown => { dropdown.open = false; });
  if (restoreFocus) menuToggle.focus();
}

menuToggle.addEventListener('click', () => {
  const open = menuToggle.getAttribute('aria-expanded') !== 'true';
  navigation.classList.toggle('is-open', open);
  menuToggle.setAttribute('aria-expanded', String(open));
  if (!open) dropdowns.forEach(dropdown => { dropdown.open = false; });
});

dropdowns.forEach(dropdown => {
  dropdown.addEventListener('toggle', () => {
    if (dropdown.open) dropdowns.forEach(other => {
      if (other !== dropdown) other.open = false;
    });
  });
});

navigation.addEventListener('click', event => {
  if (event.target.closest('a')) closeMenus();
});

document.addEventListener('click', event => {
  if (!event.target.closest('.site-header')) closeMenus();
});

document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  if (navigation.classList.contains('is-open')) closeMenus(true);
  else dropdowns.forEach(dropdown => {
    if (dropdown.open) {
      dropdown.open = false;
      dropdown.querySelector('summary').focus();
    }
  });
});

window.matchMedia('(min-width: 1024px)').addEventListener('change', () => closeMenus());
}
document.querySelector('#year').textContent = new Date().getFullYear();

document.querySelectorAll('[data-landing-dialog]').forEach(button => {
  button.addEventListener('click', () => {
    document.getElementById(button.dataset.landingDialog)?.showModal();
  });
});

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const hero = document.querySelector('.hero');
const heroVideo = document.querySelector('#hero-video');
if (hero && heroVideo) {
const mobileVideo = window.matchMedia('(max-width: 700px)');
const connection = navigator.connection;
// Keep the mobile backdrop behind all of the copy when text size or wrapping changes.
const heroCopy = hero.querySelector('.hero-content');
if (heroCopy && 'ResizeObserver' in window) {
  new ResizeObserver(() => {
    hero.style.setProperty('--hero-copy-height', `${heroCopy.getBoundingClientRect().height}px`);
  }).observe(heroCopy);
}
let wantsPlayback = false;
let playbackReady = false;
// Phones keep the still poster: on a phone the hero is only a strip behind the heading, and the 2 MB
// mobile loop became the page's Largest Contentful Paint (~5.8 s) on cellular data. Desktop keeps it.
const autoPlaybackAllowed = () => !mobileVideo.matches && !reduceMotion.matches && !connection?.saveData && !['slow-2g', '2g', '3g'].includes(connection?.effectiveType);
let heroVisible = true;

function ensureVideoSource() {
  const source = mobileVideo.matches ? heroVideo.dataset.mobileSrc : heroVideo.dataset.desktopSrc;
  if (heroVideo.getAttribute('src') === source) return;
  heroVideo.closest('.hero-media').classList.remove('is-ready');
  heroVideo.src = source;
  heroVideo.load();
}

function syncVideoPlayback() {
  if (!playbackReady || !wantsPlayback || !heroVisible || document.hidden) {
    heroVideo.pause();
    return;
  }
  ensureVideoSource();
  heroVideo.play().catch(error => {
    if (error.name !== 'AbortError' && heroVisible && !document.hidden) {
      wantsPlayback = false;
    }
  });
}

if (heroVideo.canPlayType('video/mp4')) {
  heroVideo.muted = true;
  heroVideo.defaultMuted = true;
  heroVideo.addEventListener('playing', () => {
    heroVideo.closest('.hero-media').classList.add('is-ready');
  });
  heroVideo.addEventListener('error', () => {
    wantsPlayback = false;
    heroVideo.closest('.hero-media').classList.remove('is-ready');
  });
  reduceMotion.addEventListener('change', () => {
    wantsPlayback = playbackReady && autoPlaybackAllowed();
    syncVideoPlayback();
  });
  mobileVideo.addEventListener('change', () => {
    wantsPlayback = playbackReady && autoPlaybackAllowed();
    syncVideoPlayback();
  });
  document.addEventListener('visibilitychange', syncVideoPlayback);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      heroVisible = entry.isIntersecting;
      syncVideoPlayback();
    }, { threshold: 0 }).observe(hero.querySelector('.hero-content') || hero);
  }
  // Let the poster, fonts and consultation form render before requesting video.
  const deferVideo = () => setTimeout(() => {
    const start = () => {
      if (playbackReady) return;
      playbackReady = true;
      wantsPlayback = autoPlaybackAllowed();
      syncVideoPlayback();
    };
    if ('requestIdleCallback' in window) requestIdleCallback(start, {timeout: 2000});
    else start();
  }, 1200);
  if (document.readyState === 'complete') deferVideo();
  else window.addEventListener('load', deferVideo, {once: true});
  syncVideoPlayback();
}
}

// Keep the mobile action bar away from the form and on-screen keyboard.
const consultationForm = document.querySelector('#contact');
const mobileContact = document.querySelector('.mobile-contact');
if (consultationForm && mobileContact && 'IntersectionObserver' in window) {
  let formVisible = false;
  const syncContactBar = () => {
    mobileContact.hidden = formVisible || (window.visualViewport?.height < window.innerHeight * .75);
  };
  new IntersectionObserver(([entry]) => {
    formVisible = entry.isIntersecting;
    syncContactBar();
  }, {rootMargin: '0px 0px 80px 0px'}).observe(consultationForm);
  window.visualViewport?.addEventListener('resize', syncContactBar);
}

const reviewsSection = document.querySelector('.reviews');
const reviewsTrack = document.querySelector('.reviews-track');
const reviewCards = [...document.querySelectorAll('.review-card')];
const reviewPosition = document.querySelector('.reviews-position');
const reviewDialog = document.querySelector('#review-dialog');

if (reviewsSection && reviewsTrack && reviewCards.length) {
  reviewsSection.classList.add('is-ready');
  const previousReviews = document.querySelector('.reviews-previous');
  const nextReviews = document.querySelector('.reviews-next');
  const reviewStep = () => reviewCards[1].offsetLeft - reviewCards[0].offsetLeft;
  let reviewTarget = reviewsTrack.scrollLeft;

  function updateReviews() {
    reviewTarget = reviewsTrack.scrollLeft;
    const visibleCount = Math.min(reviewCards.length, Math.round(reviewsTrack.clientWidth / reviewStep()));
    const first = Math.min(reviewCards.length - visibleCount, Math.max(0, Math.round(reviewsTrack.scrollLeft / reviewStep())));
    reviewPosition.textContent = `${first + 1}–${Math.min(first + visibleCount, reviewCards.length)} of ${reviewCards.length}`;
    previousReviews.hidden = nextReviews.hidden = reviewCards.length <= visibleCount;
    reviewCards.forEach(card => {
      const quote = card.querySelector('.review-quote');
      card.querySelector('.review-read-more').hidden = quote.scrollHeight <= quote.clientHeight + 1;
    });
  }

  function moveReviews(direction) {
    const maxScroll = reviewsTrack.scrollWidth - reviewsTrack.clientWidth;
    let destination = reviewTarget + direction * reviewStep();
    if (direction > 0 && reviewTarget >= maxScroll - 2) destination = 0;
    if (direction < 0 && reviewTarget <= 2) destination = maxScroll;
    reviewTarget = Math.max(0, Math.min(maxScroll, destination));
    reviewsTrack.scrollTo({ left: reviewTarget, behavior: reduceMotion.matches ? 'instant' : 'smooth' });
  }

  previousReviews.addEventListener('click', () => moveReviews(-1));
  nextReviews.addEventListener('click', () => moveReviews(1));
  reviewsTrack.addEventListener('keydown', event => {
    if (event.target !== reviewsTrack || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    moveReviews(event.key === 'ArrowRight' ? 1 : -1);
  });
  let reviewScrollTimer;
  reviewsTrack.addEventListener('scroll', () => {
    clearTimeout(reviewScrollTimer);
    reviewScrollTimer = setTimeout(updateReviews, 150);
  }, { passive: true });
  new ResizeObserver(updateReviews).observe(reviewsTrack);
  document.fonts.ready.then(updateReviews);

  reviewCards.forEach(card => {
    card.querySelector('.review-read-more').addEventListener('click', () => {
      document.querySelector('#review-dialog-name').textContent = card.querySelector('.review-name').textContent;
      document.querySelector('.review-dialog-quote').textContent = card.querySelector('.review-quote').textContent;
      reviewDialog.showModal();
    });
  });
  updateReviews();
}

// Cloudflare Turnstile: an invisible human check on every lead form; netlify/lib/turnstile.mjs
// checks its token. One widget serves both John Crawford sites. Other hosts, such as Netlify
// previews, get Cloudflare's always-pass test key. The widget is "John Crawford lead forms" in the
// gbp@shadestrategy.com Cloudflare account; the server only checks once TURNSTILE_SECRET_KEY is set.
const TURNSTILE_LIVE_HOSTS = ['www.johncrawfordcompany.com', 'johncrawfordcompany.com', 'go.johncrawfordcompany.com'];
const TURNSTILE_SITE_KEY = TURNSTILE_LIVE_HOSTS.includes(location.hostname) ? '0x4AAAAAAF1MJ5a53NsFXu0h' : '1x00000000000000000000AA';
// Cloudflare honours a token for 300 s. One older than this is swapped for a fresh one before
// sending, so a visitor who took a while (or left the tab in the background) isn't refused.
const TURNSTILE_MAX_TOKEN_AGE_MS = 270000;
let turnstileLoaded;
function humanCheck(form) {
  if (!TURNSTILE_SITE_KEY) return { token: async () => '', reset() {} };
  turnstileLoaded ??= new Promise((resolve, reject) => {
    window.onTurnstileLoad = resolve;
    document.head.append(Object.assign(document.createElement('script'), {
      src: 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=onTurnstileLoad', async: true, onerror: reject,
    }));
  });
  const container = Object.assign(document.createElement('div'), { className: 'lead-form-turnstile' });
  // Below the button: when Cloudflare does show its "Verify you are human" box (VPNs, privacy browsers),
  // it opens under the button instead of pushing the button down just as the visitor goes to tap it.
  form.querySelector('button[type="submit"]').after(container);
  let widget;
  let failed = false;
  let needsTick = false;
  // When the current token arrived (0 = none yet, or it was just reset).
  let issuedAt = 0;
  turnstileLoaded.then(() => {
    widget = turnstile.render(container, {
      sitekey: TURNSTILE_SITE_KEY, action: form.dataset.leadForm, size: 'flexible', appearance: 'interaction-only',
      'refresh-expired': 'auto',
      callback: () => { issuedAt = Date.now(); },
      'before-interactive-callback': () => { needsTick = true; },
      'error-callback': () => { failed = true; },
    });
  }, () => { failed = true; });
  return {
    // The token; '' when the check couldn't run (the server then decides); null while the
    // visitor still has to tick the box.
    async token() {
      // A token Cloudflare marks expired, or one close to it, is swapped for a fresh one first.
      try {
        if (widget !== undefined && !failed
          && (turnstile.isExpired?.(widget) || (issuedAt && Date.now() - issuedAt > TURNSTILE_MAX_TOKEN_AGE_MS))) {
          issuedAt = 0;
          turnstile.reset(widget);
        }
      } catch {}
      for (let waited = 0; waited < 8000; waited += 200) {
        if (failed) return '';
        const token = widget !== undefined && turnstile.getResponse(widget);
        if (token) return token;
        await new Promise(resolve => setTimeout(resolve, 200));
      }
      return needsTick ? null : '';
    },
    // Tokens work once, so a failed send needs a fresh one.
    reset() { if (widget !== undefined) { issuedAt = 0; turnstile.reset(widget); } },
  };
}

// Lead forms post to /api/lead (netlify/functions/lead.mjs), which sends the lead to GoHighLevel.
// netlify/lib/lead.mjs refuses anything sent sooner than this after the page loads.
const LEAD_MIN_FILL_MS = 3000;
const LEAD_CALL_US = 'We couldn’t confirm your request. Please call (818) 884-5464 before sending it again.';

// The ad values in this page's address, which netlify/lib/lead.mjs writes in a note on the contact.
// Nothing is saved in the browser, and a problem here never holds up the lead. Cut to the 200
// characters the note keeps, so a very long address can't make the request too large.
const AD_CLICK_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'gclid', 'gbraid', 'wbraid', 'fbclid'];
function adClick() {
  try {
    // Visitors who opted out of ad tracking (see /privacy/) or send Global Privacy Control are left out.
    if (window.jcAdOptOut) return undefined;
    const params = new URLSearchParams(location.search);
    const found = AD_CLICK_KEYS.filter(key => params.get(key)).map(key => [key, params.get(key).slice(0, 200)]);
    return found.length ? Object.fromEntries(found) : undefined;
  } catch {
    return undefined;
  }
}

document.querySelectorAll('form[data-lead-form]').forEach(form => {
  const status = form.querySelector('.lead-form-status');
  const button = form.querySelector('button[type="submit"]');
  const buttonLabel = button.textContent;
  // Checkboxes (the optional SMS consent) are never validated, so their aria-describedby stays on the disclosure.
  const fields = [...form.querySelectorAll('input:not([type="radio"]):not([type="checkbox"]):not([name="website"]), select, textarea')];
  let pending = false;
  const human = humanCheck(form);

  function problem(field) {
    const value = field.value.trim();
    if (!value) return field.required ? 'Please complete the ' + field.labels[0].textContent.toLowerCase() + ' field.' : '';
    if (field.type === 'email' && !field.validity.valid) return 'Please enter a valid email address.';
    if (field.type === 'tel') {
      const digits = value.replace(/\D/g, '');
      if (!(digits.length === 10 || (digits.length === 11 && digits.startsWith('1')))) return 'Please enter a 10-digit US phone number.';
    }
    if (field.name === 'postal-code' && !/^\d{5}$/.test(value)) return 'Please enter a 5-digit ZIP code.';
    return '';
  }

  // The message under the button is for the send itself (thank you, a failed send, the person check).
  function show(message, isError) {
    status.textContent = message;
    status.classList.toggle('is-error', isError);
    status.focus();
  }

  // Each field gets its own message, right under it, so every field that needs fixing is named at
  // once (WCAG 3.3.1 / 3.3.3). They start hidden, so the form's layout doesn't change until a send fails.
  const fieldErrors = new Map(fields.map(field => {
    const message = Object.assign(document.createElement('p'), { id: field.id + '-error', className: 'lead-field-error', hidden: true });
    field.after(message);
    return [field, message];
  }));

  function markField(field, error) {
    const message = fieldErrors.get(field);
    message.textContent = error;
    message.hidden = !error;
    field.setAttribute('aria-invalid', String(!!error));
    if (error) field.setAttribute('aria-describedby', message.id);
    else field.removeAttribute('aria-describedby');
  }

  // Fields the last send flagged. Each is checked again on every input until the next send: its
  // message always says what's wrong now (typing "818" in an empty phone field turns "Please
  // complete..." into the 10-digit message), goes as soon as the value is valid, and comes back if
  // it becomes invalid again (say, backspacing a digit). Fields not flagged stay quiet, and focus
  // never moves while typing.
  const flagged = new Set();
  fields.forEach(field => field.addEventListener('input', () => {
    if (flagged.has(field)) markField(field, problem(field));
  }));

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (pending) return;
    flagged.clear();
    const invalid = fields.filter(field => {
      const error = problem(field);
      markField(field, error);
      if (error) flagged.add(field);
      return error;
    });
    if (invalid.length) {
      // The messages are under the fields; clear any older one (such as a failed send) under the button.
      status.textContent = '';
      status.classList.remove('is-error');
      // Typed values stay; the first field to fix gets focus (scroll-margin keeps it clear of the call bar).
      invalid[0].focus();
      return;
    }
    pending = true;
    button.disabled = true;
    button.textContent = 'Sending…';
    form.setAttribute('aria-busy', 'true');
    status.textContent = '';
    try {
      // Someone whose browser autofills the form can be faster than the minimum;
      // wait it out rather than have the lead rejected.
      const wait = LEAD_MIN_FILL_MS + 100 - performance.now();
      const [token] = await Promise.all([human.token(), wait > 0 && new Promise(resolve => setTimeout(resolve, wait))]);
      if (token === null) throw new Error('Please tick the box to confirm you’re a person, then send again.');
      const payload = Object.fromEntries(new FormData(form));
      payload.form = form.dataset.leadForm;
      // No SMS consent on these landing pages (leads are not texted); the lead function records it as No.
      payload.page = location.pathname;
      // Time since the page started loading, on this browser's own clock.
      payload.elapsedMs = Math.round(performance.now());
      payload.adClick = adClick();
      payload['cf-turnstile-response'] = token;
      const response = await fetch('/api/lead', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        // AbortSignal.timeout is missing before Safari 16; send without a timeout there rather than fail.
        signal: AbortSignal.timeout?.(20000),
      });
      const result = await response.json();
      if (!response.ok || result.success !== true) throw new Error(result.error || LEAD_CALL_US);
      // Keep the email for Google Ads enhanced conversions before the form is cleared (see below).
      const leadEmail = String(payload.email || '').trim().toLowerCase();
      form.reset();
      form.classList.add('is-sent');
      show(result.warning || 'Thank you. We received your request. We’ll contact you to discuss your project and provide a free quote.', false);
      // Meta Pixel lead, only for a lead GHL confirmed. The pixel isn't loaded for visitors who opted out of
      // ad tracking or send Global Privacy Control, so fbq doesn't exist for them. No contact details are sent.
      try { if (typeof fbq === 'function') fbq('track', 'Lead'); } catch {}
      // Google Ads lead conversion ("SS - Submit Lead Form"), also only for a lead GHL confirmed. The GHL
      // contact id is the transaction id, so a repeat send for the same contact counts once. Google Consent
      // Mode (set by the privacy-choices script in <head>) decides whether Google may use ad cookies and user data.
      // Enhanced conversions, email only: the Google tag hashes the email before sending it to Google Ads
      // ('allow_enhanced_conversions' is on in the AW config in <head>). Phone, name, message and SMS choices
      // are never sent (the privacy policy promises mobile numbers aren't shared). Skipped for visitors who
      // opted out or send Global Privacy Control. GA4 ignores user_data (user-provided data collection is off).
      try {
        if (typeof gtag === 'function') {
          if (!window.jcAdOptOut && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(leadEmail)) gtag('set', 'user_data', { email: leadEmail });
          gtag('event', 'conversion', { send_to: 'AW-853283675/sDwoCL-Q6uEcENum8JYD', ...(result.contactId ? { transaction_id: 'lead_' + result.contactId } : {}) });
        }
      } catch {}
      // GA4 lead event, only on the live go. host (where the <head> snippet loads GA4). send_to keeps it out
      // of Google Ads. No contact details are sent.
      try {
        if (location.hostname === GA4_HOST && typeof gtag === 'function') gtag('event', 'generate_lead', { send_to: GA4_ID, form_id: form.dataset.leadForm || 'quote' });
      } catch {}
    } catch (error) {
      show(error.name === 'TimeoutError' || error instanceof TypeError || error instanceof SyntaxError ? LEAD_CALL_US : error.message, true);
    } finally {
      if (!form.classList.contains('is-sent')) human.reset();
      pending = false;
      button.disabled = false;
      button.textContent = buttonLabel;
      form.removeAttribute('aria-busy');
    }
  });

  // The button is off in the HTML until this script can handle the form. Sent any earlier, the browser would
  // load the page again with the visitor's name, phone and email in its address, which Google Analytics and
  // Google Ads record.
  button.disabled = false;
});

// Manual mobile reviews: native swipe, arrow buttons and a height fitted to the active card.
const landingReviewSection = document.querySelector('.landing-review-strip');
if (landingReviewSection) {
  const track = landingReviewSection.querySelector('.landing-reviews-track');
  const controls = landingReviewSection.querySelector('.landing-reviews-controls');
  if (track && controls) {
    const mobile = matchMedia('(max-width: 600px)');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const cards = [...track.querySelectorAll('.landing-review-item')];
    let current = 0;
    let lastWidth = 0;
    let scrollTimer;
    const fitCard = () => {
      track.style.height = mobile.matches ? `${cards[current].offsetHeight}px` : '';
    };
    const move = direction => {
      current = (current + direction + cards.length) % cards.length;
      fitCard();
      track.scrollTo({ left: current * track.clientWidth, behavior: reduced.matches ? 'instant' : 'smooth' });
      clearTimeout(scrollTimer);
      scrollTimer = setTimeout(fitCard, reduced.matches ? 0 : 500);
    };
    controls.querySelector('.landing-reviews-previous').addEventListener('click', () => move(-1));
    controls.querySelector('.landing-reviews-next').addEventListener('click', () => move(1));
    track.addEventListener('keydown', event => {
      if (!mobile.matches || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      move(event.key === 'ArrowRight' ? 1 : -1);
    });
    track.addEventListener('scroll', () => {
      if (!mobile.matches) return;
      clearTimeout(scrollTimer);
      scrollTimer = setTimeout(() => {
        current = Math.max(0, Math.min(cards.length - 1, Math.round(track.scrollLeft / track.clientWidth)));
        fitCard();
      }, 120);
    }, { passive: true });
    const resize = () => {
      controls.hidden = !mobile.matches;
      track.tabIndex = mobile.matches ? 0 : -1;
      if (lastWidth !== track.clientWidth) {
        lastWidth = track.clientWidth;
        track.scrollTo({ left: mobile.matches ? current * lastWidth : 0, behavior: 'instant' });
      }
      fitCard();
    };
    const observer = new ResizeObserver(resize);
    cards.forEach(card => observer.observe(card));
    mobile.addEventListener('change', resize);
    document.fonts.ready.then(resize);
    resize();
  }
}
