import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = path => readFileSync(new URL(`../dist/${path}`, import.meta.url), 'utf8');
const LANDINGS = ['index.html', 'motorized-shades/index.html'];

// Five stars only under the trust line (Emil 2026-12-03): no rating number or review count to keep up to date.
test('both quote forms show five stars under the trust line, with no rating number or count', () => {
  for (const page of LANDINGS) {
    const html = read(page);
    assert.match(html, /<p class="landing-trust">Authorized Hunter Douglas Dealer<\/p>\n\s*<p class="landing-rating"><span class="landing-rating-stars" role="img" aria-label="Five-star Google reviews">★★★★★<\/span><\/p>/, page);
    assert.doesNotMatch(html, /4\.9 from|Google reviews<\/span>/, page);
  }
});

test('both quote forms say what happens next, right after the submit button', () => {
  for (const page of LANDINGS) {
    const html = read(page);
    assert.match(html, /<button class="btn btn-primary" type="submit">Get a Free Quote<\/button>\n\s*<p class="landing-next-step">We’ll call you to discuss your project and provide a free quote\.<\/p>/, page);
  }
});

test('the phone action bar shows the number and dials the main line', () => {
  for (const page of LANDINGS) {
    const bar = read(page).match(/<div class="mobile-contact"[^>]*>([\s\S]*?)<\/div>/)?.[1];
    assert.ok(bar, `${page}: action bar`);
    // The visible number lets Google's call tracking swap in its forwarding number for ad visitors.
    assert.match(bar, /<a class="mobile-contact-call" href="tel:\+18188845464"><svg[^>]*aria-hidden="true"[^>]*>[\s\S]*?<\/svg><span>Call \(818\) 884-5464<\/span><\/a>/, page);
    assert.match(bar, /<a href="#contact">Get a Free Quote<\/a>/, page);
  }
});

test('landing pages load the stylesheet version with these styles', () => {
  const css = read('landings.css');
  for (const rule of ['.landing-form .landing-rating', '.landing-form .landing-next-step', '.mobile-contact .mobile-contact-call', '.landing-form .lead-field-error']) assert.ok(css.includes(rule), rule);
  for (const page of LANDINGS) assert.match(read(page), /landings\.css\?v=quickfix-20261212/, page);
});

// Touch targets (Emil 2026-12-10): quote form fields are at least 48px tall on every screen size.
test('quote form fields are at least 48px tall on phones and larger screens', () => {
  const css = read('landings.css');
  const heights = [...css.matchAll(/\.landing-form \.landing-form-field input \{[^}]*min-height: (\d+)px/g)].map(m => Number(m[1]));
  assert.ok(heights.length >= 3, 'field rules found');
  for (const h of heights) assert.ok(h >= 48, `field min-height ${h}px`);
});

// Footer and small text (quick-fix pass 2026-12-12): the footer links the main website in the same tab,
// and the header buttons, quote button and hero service area are at least 12px on phones.
test('both landing footers link the main website in the same tab', () => {
  for (const page of LANDINGS) {
    const nav = read(page).match(/<nav class="landing-footer-information"[^>]*>([\s\S]*?)<\/nav>/)?.[1];
    assert.ok(nav, `${page}: footer links`);
    assert.match(nav, /<a href="https:\/\/www\.johncrawfordcompany\.com\/">Visit our main website<\/a>/, page);
  }
});

test('header buttons, quote button and hero service area use at least 12px text', () => {
  const css = read('landings.css');
  assert.match(css, /\.landing-call-cta \{[^}]*font-size: 12px/);
  assert.match(css, /\.landing-page \.header-cta \{ font-size: 12px; \}/);
  assert.match(css, /\.landing-page \.landing-form > \.btn \{[^}]*font-size: 12px/);
  for (const m of css.matchAll(/\.landing-service-area \{[^}]*font-size: (\d+)px/g)) assert.ok(Number(m[1]) >= 12, m[0]);
  for (const m of css.matchAll(/\.landing-call-cta \{[^}]*font-size: (\d+)px/g)) assert.ok(Number(m[1]) >= 12, m[0]);
});
