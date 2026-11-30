import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import {submitLead, MIN_FILL_MS} from '../netlify/lib/lead.mjs';
import {createLeadHandler} from '../netlify/lib/lead-http.mjs';

// These tests post without a Turnstile token; keep a build's real TURNSTILE_SECRET_KEY
// (Netlify sets it for production builds) from switching the human check on here.
delete process.env.TURNSTILE_SECRET_KEY;

const read = path => readFileSync(new URL(`../dist/${path}`, import.meta.url), 'utf8');
const text = html => html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ');
const COMPANY = 'John Crawford Company';

// The landing pages don't text leads, so they collect no SMS consent (Nov 30, 2026). SMS opt-in happens only
// on the website forms; under the button the landing form links the Privacy Policy and Terms instead.
test('landing forms have no SMS checkboxes and link the Privacy Policy and Terms under the button', () => {
  for (const page of ['index.html', 'motorized-shades/index.html']) {
    const html = read(page);
    const form = html.match(/<form class="landing-form"[\s\S]*?<\/form>/)[0];
    assert.doesNotMatch(form, /sms_transactional|sms_marketing|landing-sms-consent|type="checkbox"/, `${page}: no SMS consent on the landing form`);
    const terms = form.match(/<p class="landing-privacy">[\s\S]*?<\/p>/)?.[0];
    assert.ok(terms, `${page}: terms line`);
    assert.ok(form.indexOf('type="submit"') < form.indexOf('class="landing-privacy"'), `${page}: terms line sits under the button`);
    assert.ok(text(terms).includes('By requesting a quote, you agree to our Privacy Policy and Terms.'));
    for (const href of ['/privacy/', '/terms/', '/privacy/#your-privacy-choices']) assert.ok(terms.includes(`href="${href}"`), `${page}: ${href}`);
    assert.doesNotMatch(html, /landing-privacy-dialog/, `${page}: the old privacy dialog is gone`);
  }
});

test('app.js no longer sends SMS choices from the landing form', () => {
  const app = read('app.js');
  assert.doesNotMatch(app, /smsTransactionalOptIn|smsMarketingOptIn|sms_transactional|sms_marketing/);
  assert.ok(app.includes(':not([type="checkbox"])'), 'field validation still skips checkboxes');
});

test('the policies say these pages collect no SMS consent; the SMS page points to the website forms', () => {
  const privacy = text(read('privacy/index.html'));
  assert.ok(privacy.includes('These pages do not collect consent to text messages'));
  assert.ok(privacy.includes('Mobile information will not be shared with third parties or affiliates for marketing or promotional purposes.'));
  const terms = text(read('terms/index.html'));
  assert.ok(terms.includes('SMS Terms'));
  assert.ok(existsSync(new URL('../dist/sms-consent/index.html', import.meta.url)));
  const sms = read('sms-consent/index.html');
  assert.match(sms, /<h1>SMS Consent and Messaging Information<\/h1>/);
  assert.match(sms, /<meta name="robots" content="noindex, nofollow">/);
  assert.ok(text(sms).includes('Visitors opt in only through the contact and quote forms on our website'));
  assert.ok(text(sms).includes('These go.johncrawfordcompany.com quote pages do not collect SMS consent.'));
  assert.ok(text(sms).includes(`${COMPANY} does not sell, rent, lease, or share SMS opt-in data, phone numbers, or consent records with third parties or affiliates for their marketing or promotional purposes.`));
  assert.ok(text(sms).includes('Effective November 30, 2026.'));
  for (const page of ['privacy/index.html', 'terms/index.html', 'accessibility/index.html', 'sms-consent/index.html', 'index.html', 'motorized-shades/index.html']) {
    assert.match(read(page), /<a href="\/sms-consent\/"( aria-current="page")?>SMS Terms<\/a>/, `${page}: footer SMS Terms link`);
    assert.match(read(page), /<a href="\/privacy\/#your-privacy-choices">Your Privacy Choices<\/a>/, `${page}: footer Your Privacy Choices link`);
  }
});

const env = {GHL_PRIVATE_TOKEN: 'pit-test', GHL_LOCATION_ID: 'loc-test'};
const now = () => new Date('2026-11-25T08:00:00.000Z');
const lead = (extra = {}) => ({
  form: 'quote', page: '/', name: 'Ada Lovelace', phone: '(818) 555-0142', email: 'ada@example.com',
  'appointment-type': 'showroom', website: '', elapsedMs: MIN_FILL_MS + 500, ...extra,
});
function ghl() {
  const calls = [];
  const fetcher = async (url, init) => {
    calls.push({url, body: JSON.parse(init.body)});
    return new Response(JSON.stringify(url.endsWith('/notes') ? {} : {contact: {id: 'c-1'}}), {status: 200});
  };
  return {calls, fetcher};
}
// Through the real /api/lead handler, as app.js posts it.
async function post(data) {
  const {calls, fetcher} = ghl();
  const handler = createLeadHandler((body, options) => submitLead(body, {...options, fetcher, env, now}));
  const response = await handler(new Request('https://go.example.com/api/lead', {
    method: 'POST', headers: {origin: 'https://go.example.com', 'content-type': 'application/json'}, body: JSON.stringify(data),
  }), {ip: '1.2.3.4'});
  assert.equal(response.status, 200);
  return calls;
}

test('SMS opt-ins become tags (last) and note lines only when true', async () => {
  for (const [service, promo, tags] of [
    [true, true, ['sms-transactional-opt-in', 'sms-marketing-opt-in']],
    [true, false, ['sms-transactional-opt-in']],
    [false, true, ['sms-marketing-opt-in']],
    [false, false, []],
    ['true', 1, []],
  ]) {
    const calls = await post(lead({smsTransactionalOptIn: service, smsMarketingOptIn: promo}));
    assert.deepEqual(calls[0].body.tags, ['google_window treatments', 'showroom-appointment', ...tags], `${service}/${promo}`);
    const noteBody = calls[1].body.body;
    assert.equal(calls[0].body.customFields[0].field_value, noteBody);
    const lines = noteBody.split('\n');
    assert.deepEqual(lines.slice(-3), [
      `Service SMS opt-in: ${service === true ? 'Yes' : 'No'}`,
      `Promotional SMS opt-in: ${promo === true ? 'Yes' : 'No'}`,
      'SMS consent captured 2026-11-25T08:00:00.000Z from /',
    ]);
  }
});

test('without SMS fields the lead still goes through, recorded as No, with no SMS tags', async () => {
  const calls = await post(lead({page: '/motorized-shades/'}));
  assert.deepEqual(calls[0].body.tags, ['google_motorized shades', 'showroom-appointment']);
  assert.match(calls[1].body.body, /Service SMS opt-in: No\nPromotional SMS opt-in: No\nSMS consent captured 2026-11-25T08:00:00\.000Z from \/motorized-shades\/$/);
});

test('an odd page value is not written into the consent record', async () => {
  const calls = await post(lead({page: 'javascript:alert(1)', smsTransactionalOptIn: true}));
  assert.match(calls[1].body.body, /from unknown page$/);
});

// Like the approved Shenandoah policies: accurate hosting and a postal address on both policy pages.
test('policy pages name the business address and real hosting', () => {
  for (const page of ['privacy/index.html', 'terms/index.html']) {
    const body = text(read(page));
    assert.match(body, /John Crawford Company, 22311 Ventura Blvd #101, Woodland Hills, CA 91364/);
    assert.doesNotMatch(body, /ChatGPT Sites/);
  }
});
