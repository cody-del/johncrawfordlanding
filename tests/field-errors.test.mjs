import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

// Runs dist/app.js's real quote-form code against a small fake form (name, phone, email, as on both
// landing pages). Nothing here reaches the network: fetch is a stub that records calls.
function quoteForm({serverError, search = '', optOut = false} = {}) {
  const app = readFileSync(new URL('../dist/app.js', import.meta.url), 'utf8');
  const start = app.indexOf('const LEAD_MIN_FILL_MS');
  const end = app.indexOf('\n});\n', app.indexOf("document.querySelectorAll('form[data-lead-form]')")) + 5;
  const doc = {activeElement: null};

  function element(props = {}) {
    const attrs = {};
    const listeners = {};
    const classes = new Set();
    const el = Object.assign({
      setAttribute(name, value) { attrs[name] = String(value); },
      getAttribute(name) { return name in attrs ? attrs[name] : null; },
      removeAttribute(name) { delete attrs[name]; },
      addEventListener(type, fn) { (listeners[type] ??= []).push(fn); },
      fire(type) { return Promise.all((listeners[type] ?? []).map(fn => fn({preventDefault() {}}))); },
      focus() { doc.activeElement = el; },
      after(node) { el.nextSibling = node; },
      classList: {
        toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)),
        add: name => classes.add(name), remove: name => classes.delete(name), contains: name => classes.has(name),
      },
    }, props);
    return el;
  }
  const field = (id, name, type, label) => {
    const f = element({id, name, type, value: '', required: true, labels: [{textContent: label}]});
    // Like the browser's own check for type="email".
    Object.defineProperty(f, 'validity', {get: () => ({valid: type !== 'email' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.value)})});
    return f;
  };
  const fields = [
    field('lead-name', 'name', 'text', 'Full name'),
    field('lead-phone', 'phone', 'tel', 'Phone number'),
    field('lead-email', 'email', 'email', 'Email'),
  ];
  const status = element({id: 'lead-status', textContent: ''});
  const button = element({textContent: 'Get a Free Quote', disabled: true});
  const form = element({
    dataset: {leadForm: 'quote'},
    querySelector: selector => ({'.lead-form-status': status, 'button[type="submit"]': button})[selector],
    querySelectorAll: () => fields,
    reset() {},
  });
  const fetches = [];
  const sandbox = {
    document: {querySelectorAll: () => [form], createElement: () => element({textContent: ''}), get activeElement() { return doc.activeElement; }},
    location: {pathname: '/', hostname: 'localhost', search},
    window: {jcAdOptOut: optOut},
    URLSearchParams,
    performance: {now: () => 60_000},
    setTimeout: fn => setImmediate(fn),
    AbortSignal: {},
    FormData: class { constructor() { return fields.map(f => [f.name, f.value]); } },
    fetch: async (url, options) => {
      fetches.push({url, options});
      return {ok: !serverError, json: async () => (serverError ? {success: false, error: serverError} : {success: true})};
    },
    humanCheck: () => ({token: async () => '', reset() {}}),
  };
  vm.runInNewContext(app.slice(start, end), sandbox);
  const [name, phone, email] = fields;
  const messageFor = f => f.nextSibling;
  return {
    form, status, button, fields, name, phone, email, fetches, doc, messageFor,
    submit: () => form.fire('submit'),
    type: async (f, value) => { f.value = value; await f.fire('input'); },
    // What each field shows: its visible message (or null), aria-invalid and aria-describedby.
    shown: () => fields.map(f => ({
      id: f.id, message: messageFor(f).hidden ? null : messageFor(f).textContent,
      invalid: f.getAttribute('aria-invalid'), describedby: f.getAttribute('aria-describedby'),
    })),
  };
}

// tests/lead.test.mjs checks that the button is off in both pages' HTML. Pressed before app.js handles the form,
// the browser would load the page again with the visitor's details in its address.
test('the quote button is off until app.js handles the form, then on', () => {
  assert.equal(quoteForm().button.disabled, false);
});

test('each field gets a hidden message right after it before any send, so the layout is unchanged', () => {
  const {fields, messageFor} = quoteForm();
  for (const f of fields) {
    const message = messageFor(f);
    assert.equal(message.id, `${f.id}-error`);
    assert.equal(message.className, 'lead-field-error');
    assert.equal(message.hidden, true);
    assert.equal(f.getAttribute('aria-describedby'), null);
  }
});

test('an empty send shows all three messages at once and focuses the name field', async () => {
  const {submit, shown, doc, name, status, fetches} = quoteForm();
  await submit();
  assert.deepEqual(shown(), [
    {id: 'lead-name', message: 'Please complete the full name field.', invalid: 'true', describedby: 'lead-name-error'},
    {id: 'lead-phone', message: 'Please complete the phone number field.', invalid: 'true', describedby: 'lead-phone-error'},
    {id: 'lead-email', message: 'Please complete the email field.', invalid: 'true', describedby: 'lead-email-error'},
  ]);
  assert.equal(doc.activeElement, name);
  assert.equal(status.textContent, '', 'nothing under the button');
  assert.equal(fetches.length, 0, 'nothing is sent');
});

test('with only the name filled in, phone and email show messages and the phone field gets focus', async () => {
  const {submit, shown, doc, name, phone, type, fetches} = quoteForm();
  await type(name, 'Test Name');
  await submit();
  assert.deepEqual(shown(), [
    {id: 'lead-name', message: null, invalid: 'false', describedby: null},
    {id: 'lead-phone', message: 'Please complete the phone number field.', invalid: 'true', describedby: 'lead-phone-error'},
    {id: 'lead-email', message: 'Please complete the email field.', invalid: 'true', describedby: 'lead-email-error'},
  ]);
  assert.equal(doc.activeElement, phone);
  assert.equal(name.value, 'Test Name', 'typed value kept');
  assert.equal(fetches.length, 0);
});

test('a flagged field shows what is wrong now while it is corrected, and clears once valid; the others stay', async () => {
  const {submit, shown, phone, email, type} = quoteForm();
  await submit();
  await type(phone, '818');
  assert.deepEqual(shown()[1], {id: 'lead-phone', message: 'Please enter a 10-digit US phone number.', invalid: 'true', describedby: 'lead-phone-error'}, 'the current problem, not the stale "complete the field"');
  await type(phone, '(818) 555-0100');
  assert.deepEqual(shown()[1], {id: 'lead-phone', message: null, invalid: 'false', describedby: null});
  await type(email, 'not-an-email');
  assert.equal(shown()[2].message, 'Please enter a valid email address.');
  await type(email, '');
  assert.equal(shown()[2].message, 'Please complete the email field.');
  await type(email, 'test@example.com');
  assert.equal(shown()[2].message, null);
  assert.equal(shown()[0].message, 'Please complete the full name field.');
  // Still flagged until the next send: backspacing a digit brings the message back.
  await type(phone, '(818) 555-010');
  assert.deepEqual(shown()[1], {id: 'lead-phone', message: 'Please enter a 10-digit US phone number.', invalid: 'true', describedby: 'lead-phone-error'});
  await type(phone, '(818) 555-0100');
  assert.equal(shown()[1].message, null);
});

test('typing never shows a message on a field no send has flagged, and never moves focus', async () => {
  const {submit, shown, doc, name, phone, email, type} = quoteForm();
  await type(phone, '818');
  await type(email, 'not-an-email');
  assert.ok(shown().every(f => f.message === null && f.invalid === null), 'quiet before the first send');
  await type(name, 'Test Name');
  await type(phone, '(818) 555-0100');
  await submit();
  assert.equal(doc.activeElement, email);
  // Phone was valid at the send, so editing it again stays quiet until the next send.
  doc.activeElement = phone;
  await type(phone, '818');
  assert.equal(shown()[1].message, null);
  assert.equal(doc.activeElement, phone, 'focus stays where the visitor is typing');
  await type(email, 'test@');
  assert.equal(shown()[2].message, 'Please enter a valid email address.');
  assert.equal(doc.activeElement, phone);
});

test('format problems keep their own wording under the field', async () => {
  const {submit, shown, doc, name, phone, email, type} = quoteForm();
  await type(name, 'Test Name');
  await type(phone, '555');
  await type(email, 'not-an-email');
  await submit();
  assert.equal(shown()[1].message, 'Please enter a 10-digit US phone number.');
  assert.equal(shown()[2].message, 'Please enter a valid email address.');
  assert.equal(doc.activeElement, phone);
});

test('a failed send still shows its message under the button', async () => {
  const {submit, shown, status, doc, name, phone, email, type, fetches} = quoteForm({serverError: 'Please check your phone number.'});
  await type(name, 'Test Name');
  await type(phone, '(818) 555-0100');
  await type(email, 'test@example.com');
  await submit();
  assert.equal(fetches.length, 1);
  assert.equal(status.textContent, 'Please check your phone number.');
  assert.equal(status.classList.contains('is-error'), true);
  assert.equal(doc.activeElement, status);
  assert.ok(shown().every(f => f.message === null));
});

test('the next send decides which fields are re-checked: one that was valid at it goes quiet again', async () => {
  const {submit, shown, name, phone, email, type, fetches} = quoteForm();
  await submit();
  await type(name, 'Test Name');
  await type(phone, '(818) 555-0100');
  await type(email, 'not-an-email');
  await submit();
  assert.equal(fetches.length, 0);
  assert.equal(shown()[2].message, 'Please enter a valid email address.');
  // Phone was valid at this send, so it is no longer re-checked while typing.
  await type(phone, '(818) 555-010');
  assert.equal(shown()[1].message, null);
  await type(email, 'test@example.com');
  assert.equal(shown()[2].message, null);
});

test('the form sends the known ad values from the address, but never for a visitor who opted out', async () => {
  const send = async options => {
    const page = quoteForm(options);
    page.name.value = 'Ada King'; page.phone.value = '(818) 555-0142'; page.email.value = 'ada@example.com';
    await page.submit();
    assert.equal(page.fetches.length, 1);
    return JSON.parse(page.fetches[0].options.body);
  };
  const search = '?utm_term=motorized+shades&gclid=Cj0-1&gbraid=&email=x%40example.com&utm_campaign=' + 'c'.repeat(400);
  assert.deepEqual((await send({search})).adClick, {utm_term: 'motorized shades', gclid: 'Cj0-1', utm_campaign: 'c'.repeat(200)});
  assert.equal('adClick' in await send({}), false);
  assert.equal('adClick' in await send({search, optOut: true}), false);
});
