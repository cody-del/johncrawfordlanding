import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, statSync} from 'node:fs';

const url = path => new URL(`../dist/${path}`, import.meta.url);
const read = path => readFileSync(url(path), 'utf8');
const LANDINGS = ['index.html', 'motorized-shades/index.html'];

// Ad visitors are mostly on phones; a 400 KB logo or photo competes with the hero for the connection.
test('every image a landing page loads is right-sized (under 100 KB)', () => {
  for (const page of LANDINGS) {
    const html = read(page);
    const srcs = [...html.matchAll(/<img\b[^>]*>/g)].flatMap(([tag]) => [
      ...(tag.match(/\ssrc="([^"]+)"/)?.slice(1) ?? []),
      ...(tag.match(/\ssrcset="([^"]+)"/)?.[1].split(',').map(item => item.trim().split(/\s+/)[0]) ?? []),
    ]).filter(src => src.startsWith('/assets/') && !/\.svg(\?|$)/.test(src));
    assert.ok(srcs.length >= 8, `${page}: expected the page's images`);
    for (const src of srcs) {
      const kb = statSync(url(src.slice(1).split('?')[0])).size / 1024;
      assert.ok(kb < 100, `${page}: ${src} is ${Math.round(kb)} KB`);
    }
  }
  assert.ok(statSync(url('assets/john-crawford-logo.webp')).size < 40 * 1024, 'the logo stays small');
});

test('the hero poster stays the high-priority image and product photos load lazily as WebP', () => {
  for (const page of LANDINGS) {
    const html = read(page);
    assert.match(html, /<link rel="preload" href="\/assets\/hero-shades-poster-mobile-[^"]+\.webp" as="image" media="\(max-width: 700px\)" fetchpriority="high">/, `${page}: phone poster preload`);
    assert.doesNotMatch(html.match(/<div class="brand">.*?<\/div>/)[0], /fetchpriority/, `${page}: the logo doesn't compete with the hero`);
    assert.match(html, /<img src="\/assets\/hero-shades-poster-desktop-[^"]+\.webp" alt="" width="1280" height="720" fetchpriority="high">/, `${page}: hero poster`);
    const products = [...html.matchAll(/<article class="product"[^>]*>\s*<img\b[^>]*>/g)].map(([tag]) => tag);
    assert.equal(products.length, 4, `${page}: four product cards`);
    for (const tag of products) {
      assert.match(tag, /loading="lazy"/, `${page}: lazy product photo`);
      assert.doesNotMatch(tag, /\.jpg"/, `${page}: product photos are WebP`);
    }
  }
});
