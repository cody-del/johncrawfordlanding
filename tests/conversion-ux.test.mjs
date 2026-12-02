import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = path => readFileSync(new URL(`../dist/${path}`, import.meta.url), 'utf8');
const LANDINGS = ['index.html', 'motorized-shades/index.html'];

// Google rating checked on the Business Profile 2026-12-02 (4.9, 27 reviews). Update both pages together.
test('both quote forms show the Google rating under the trust line', () => {
  for (const page of LANDINGS) {
    const html = read(page);
    assert.match(html, /<p class="landing-trust">Authorized Hunter Douglas Dealer<\/p>\n\s*<p class="landing-rating"><span class="landing-rating-stars" aria-hidden="true">★★★★★<\/span> <span>4\.9 from 27 Google reviews<\/span><\/p>/, page);
  }
});

test('both quote forms say what happens next, right after the submit button', () => {
  for (const page of LANDINGS) {
    const html = read(page);
    assert.match(html, /<button class="btn btn-primary" type="submit">Get a Free Quote<\/button>\n\s*<p class="landing-next-step">We’ll call you to set up your free in-home consultation\.<\/p>/, page);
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
  for (const rule of ['.landing-form .landing-rating', '.landing-form .landing-next-step', '.mobile-contact .mobile-contact-call']) assert.ok(css.includes(rule), rule);
  for (const page of LANDINGS) assert.match(read(page), /landings\.css\?v=review-arrows-20261202/, page);
});
