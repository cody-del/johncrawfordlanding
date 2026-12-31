import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync, readFileSync, statSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

// No cookie banner on the landing domain (Nov 30, 2026): California opt-out model. A small inline script,
// first in <head> on the two landing pages, reads the visitor's opt-out (cookie jc_ad_optout=1 from the
// privacy page) or Global Privacy Control and sets Google Consent Mode before any Google tag loads.
const CHOICES = "window.jcAdOptOut=navigator.globalPrivacyControl===true||/(?:^|;\\s*)jc_ad_optout=1/.test(document.cookie);gtag('consent','default',{ad_storage:jcAdOptOut?'denied':'granted',ad_user_data:jcAdOptOut?'denied':'granted',ad_personalization:jcAdOptOut?'denied':'granted',analytics_storage:'granted'});";
const TAG = '<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}' + CHOICES + '</script>';
const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const pages = dir => readdirSync(dir).flatMap(name => {
  const path = join(dir, name);
  return statSync(path).isDirectory() ? pages(path) : name.endsWith('.html') ? [path] : [];
});
const wantsPixel = file => ['index.html', 'motorized-shades/index.html'].some(page => file.endsWith('/dist/' + page));

test('no page loads CookieScript; landing pages set privacy choices first in <head>', () => {
  const files = pages(dist);
  assert.ok(files.length > 0);
  for (const file of files) {
    const html = readFileSync(file, 'utf8');
    assert.doesNotMatch(html, /cookie-script\.com|data-cookiescript/, `${file}: no CookieScript on the landing domain`);
    if (!wantsPixel(file)) continue;
    assert.equal(html.split(TAG).length - 1, 1, `${file}: privacy-choices script exactly once`);
    const head = html.slice(html.indexOf('<head>'), html.indexOf('</head>'));
    assert.equal(head.indexOf('<script'), head.indexOf(TAG), `${file}: privacy-choices script must be the first script`);
  }
});

test('the Meta Pixel loads only when the visitor has not opted out, and has no noscript fallback', () => {
  let withPixel = 0;
  for (const file of pages(dist)) {
    const html = readFileSync(file, 'utf8');
    const inits = html.split("fbq('init','4317054311941000')").length - 1;
    assert.doesNotMatch(html, /facebook\.com\/tr\?/, `${file}: the noscript image would track opted-out visitors`);
    if (!wantsPixel(file)) { assert.equal(inits, 0, `${file}: no pixel expected`); continue; }
    assert.equal(inits, 1, `${file}: pixel must appear exactly once`);
    assert.ok(html.includes("<script>if(!window.jcAdOptOut){!function(f,b,e,v,n,t,s){"), `${file}: pixel wrapped in the opt-out check`);
    assert.ok(html.includes("fbq('dataProcessingOptions',['LDU'],0,0);fbq('init','4317054311941000')"), `${file}: Limited Data Use must be set right before init`);
    assert.ok(html.indexOf("if(!window.jcAdOptOut)") > html.indexOf(TAG), `${file}: pixel after the privacy-choices script`);
    withPixel++;
  }
  assert.equal(withPixel, 2);
});

test('the Lead event fires only after a confirmed lead, without contact details', () => {
  const app = readFileSync(new URL('../dist/app.js', import.meta.url), 'utf8');
  const calls = app.match(/fbq\('track', 'Lead'[^)]*\)/g) || [];
  assert.deepEqual(calls, ["fbq('track', 'Lead')"]);
  assert.ok(app.indexOf("fbq('track', 'Lead')") > app.indexOf("Thank you. We received your request"), 'Lead must follow the confirmed thank-you');
});

// ClickCease (click-fraud protection for John Crawford's ads) runs on every page, outside the
// opt-out: early in <head> after the privacy-choices script, plus its noscript frame first in <body>.
const CLICKCEASE = '<script async src="https://ob.esnbranding.com/i/812741747104d2a36e3927a603f46db5.js" class="ct_clicktrue"></script>';
const CLICKCEASE_NOSCRIPT = '<noscript><iframe src="https://ob.esnbranding.com/ns/812741747104d2a36e3927a603f46db5.html?ch=" width="0" height="0" style="display:none"></iframe></noscript>';

test('every page loads ClickCease once, with its noscript frame first in <body>', () => {
  for (const file of pages(dist)) {
    const html = readFileSync(file, 'utf8');
    assert.equal(html.split(CLICKCEASE).length - 1, 1, `${file}: ClickCease script must appear exactly once`);
    assert.ok(html.indexOf(CLICKCEASE) < html.indexOf('</head>'), `${file}: ClickCease in <head>`);
    assert.equal(html.split(CLICKCEASE_NOSCRIPT).length - 1, 1, `${file}: ClickCease noscript must appear exactly once`);
    assert.match(html, /<body[^>]*>\s*<noscript><iframe src="https:\/\/ob\.esnbranding\.com\/ns\//, `${file}: ClickCease noscript must be first in <body>`);
  }
});


// Google Ads (AW-853283675): the Google tag with the website call conversion on the two landing
// pages, after the privacy-choices script (which sets Google Consent Mode first), and none on the policy pages.
const ADS_ID = 'AW-853283675';
const ADS_LOADER = `<script async src="https://www.googletagmanager.com/gtag/js?id=${ADS_ID}"></script>`;
const ADS_CALL = `gtag('config','${ADS_ID}/YQF9CNz94rAdENum8JYD',{'phone_conversion_number':'(818) 884-5464'});`;

test('the Google Ads tag and call conversion load once on each landing page, after the privacy choices', () => {
  let withTag = 0;
  for (const file of pages(dist)) {
    const html = readFileSync(file, 'utf8');
    if (!wantsPixel(file)) { assert.ok(!html.includes(ADS_ID), `${file}: no Google Ads tag expected`); continue; }
    const head = html.slice(html.indexOf('<head>'), html.indexOf('</head>'));
    assert.equal(html.split(ADS_LOADER).length - 1, 1, `${file}: Google tag loader must appear exactly once`);
    assert.ok(head.indexOf(ADS_LOADER) > head.indexOf(TAG) && head.indexOf(ADS_LOADER) > head.indexOf(CLICKCEASE), `${file}: Google tag must follow the privacy choices and ClickCease`);
    assert.equal(head.split(`gtag('config','${ADS_ID}',{'allow_enhanced_conversions':true});`).length - 1, 1, `${file}: Google tag config (enhanced conversions allowed)`);
    assert.equal(head.split(ADS_CALL).length - 1, 1, `${file}: call conversion config`);
    assert.ok(html.includes('(818) 884-5464'), `${file}: the number Google swaps must be on the page`);
    withTag++;
  }
  assert.equal(withTag, 2);
});

test('the Google Ads lead conversion fires once, after a confirmed lead, keyed to the GHL contact', () => {
  const app = readFileSync(new URL('../dist/app.js', import.meta.url), 'utf8');
  const calls = app.match(/gtag\('event', 'conversion'[^;]*;/g) || [];
  assert.equal(calls.length, 1);
  assert.ok(calls[0].includes(`send_to: '${ADS_ID}/sDwoCL-Q6uEcENum8JYD'`));
  assert.ok(calls[0].includes("transaction_id: 'lead_' + result.contactId"));
  assert.ok(app.indexOf(calls[0]) > app.indexOf("result.success !== true"), 'conversion must follow the GHL success check');
  assert.ok(app.indexOf(calls[0]) > app.indexOf("Thank you. We received your request"), 'conversion must follow the confirmed thank-you');
});

test('the privacy policy discloses Google Ads, Meta, GA4 and the opt-out, and legal.js handles it', () => {
  const policy = readFileSync(join(dist, 'privacy/index.html'), 'utf8');
  assert.ok(policy.includes('Google tag from Google Ads'));
  assert.ok(policy.includes('Google forwarding number'));
  // app.js adClick(): saved in the contact's note, except for visitors who opted out.
  assert.ok(policy.includes('If the link that brought you here includes ad or campaign details, we save them with your quote request in HighLevel.'));
  assert.ok(policy.includes('Ad and campaign details from your link are not saved with your quote request.'));
  assert.ok(policy.includes('<h2 id="your-privacy-choices">Your Privacy Choices</h2>'));
  assert.ok(policy.includes('Global Privacy Control'));
  assert.ok(policy.includes('data-ad-optout="on"') && policy.includes('data-ad-optout="off"'));
  assert.doesNotMatch(policy, /cookie notice|Targeting cookies|Performance cookies/);
  const legal = readFileSync(join(dist, 'legal.js'), 'utf8');
  assert.ok(legal.includes("const COOKIE = 'jc_ad_optout';"));
  assert.ok(legal.includes('navigator.globalPrivacyControl === true'));
});

// Conversion friction (Dec 1, 2026): phones keep the still hero poster (no 2 MB video), and the
// Turnstile box sits under the submit button so it can never push the button down.
test('phones skip the hero video and Turnstile opens below the submit button', () => {
  const app = readFileSync(new URL('../dist/app.js', import.meta.url), 'utf8');
  assert.match(app, /const autoPlaybackAllowed = \(\) => !mobileVideo\.matches && /);
  assert.ok(app.includes(`form.querySelector('button[type="submit"]').after(container);`));
  assert.ok(!app.includes(`form.querySelector('button[type="submit"]').before(container);`));
});
