// Leads go straight to John Crawford Company's GoHighLevel location: the contact
// is upserted, then anything the visitor wrote beyond their contact details is
// added as a note. The way Beautiful Blinds & Shades' landing page sends its own
// (cody-del/beautifullanding, netlify/lib/consultation.mjs). The token and
// location come from this site's Netlify environment variables. Landing-page
// campaign tags and form configuration live in site.mjs.
import {FORMS, PAGE_LEAD_TAGS, PHONE} from './site.mjs';

export const GHL_API = 'https://services.leadconnectorhq.com';
const GHL_VERSION = '2021-07-28';
// John Crawford contact.latest_inquiry_details; remap this ID for another subaccount.
const INQUIRY_DETAILS_FIELD_ID = 'INk19lHx5XU2HQQhdFNQ';

// Submissions sooner than this after the page loads are refused. app.js waits
// it out, so a person is never caught by it.
export const MIN_FILL_MS = 3000;

// The pattern zod's z.string().email() accepts, as on the other landing pages.
export const EMAIL = /^(?!\.)(?!.*\.\.)([A-Z0-9_'+\-.]*)[A-Z0-9_+-]@([A-Z0-9][A-Z0-9-]*\.)+[A-Z]{2,}$/i;

const CONTACT_LIMITS = {name: 120, phone: 30, email: 254};

// The ad values app.js reads from the page's address, in the order the note lists them.
// Google sends gbraid or wbraid instead of gclid for some iPhone clicks.
const AD_CLICK_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'gclid', 'gbraid', 'wbraid', 'fbclid'];

// One line per known value. Anyone can write these in an address, so each is kept to one
// line of plain text and 200 characters, and other names are ignored.
function adClickLines(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return [];
  return AD_CLICK_KEYS.flatMap(key => {
    const value = typeof raw[key] === 'string' ? raw[key].replace(/[\s\u0000-\u001f\u007f-\u009f]+/g, ' ').trim().slice(0, 200) : '';
    return value ? [`${key}: ${value}`] : [];
  });
}

export async function submitLead(data, {fetcher = fetch, rateLimited = () => false, env = process.env, now = () => new Date()} = {}) {
  const fail = (status, error) => ({status, body: {success: false, error}});
  if (!data || typeof data !== 'object' || Array.isArray(data)) return fail(400, 'Please check your contact details.');
  const form = typeof data.form === 'string' && Object.hasOwn(FORMS, data.form) ? FORMS[data.form] : null;
  if (!form) return fail(400, `Unable to submit this request. Please call ${PHONE}.`);
  // Hidden field that people never see; bots fill it in.
  if (data.website) return fail(400, `Unable to submit this request. Please call ${PHONE}.`);
  // Time since the page loaded, measured on the visitor's own clock.
  if (!Number.isSafeInteger(data.elapsedMs) || data.elapsedMs < MIN_FILL_MS) return fail(400, `Unable to submit this request. Please call ${PHONE}.`);
  for (const [field, limit] of Object.entries(CONTACT_LIMITS)) {
    if (typeof data[field] !== 'string' || !data[field].trim() || data[field].trim().length > limit) return fail(400, 'Please complete all contact fields.');
  }
  const digits = data.phone.replace(/\D/g, '');
  if (!/^\d{10}$|^1\d{10}$/.test(digits) || !EMAIL.test(data.email.trim())) return fail(400, 'Please enter a valid phone number and email address.');

  // The form's own fields, checked against site.mjs. Each one either goes on
  // the contact (contactField), becomes a tag (tags), or is written in the note.
  const answers = [];
  for (const field of form.fields) {
    const raw = data[field.name];
    if (raw !== undefined && typeof raw !== 'string') return fail(400, 'Please check your details.');
    const value = (raw ?? '').trim();
    if (!value) {
      if (field.required) return fail(400, `Please complete the ${field.label.toLowerCase()} field.`);
      continue;
    }
    if (value.length > field.max || (field.options && !Object.hasOwn(field.options, value))) return fail(400, 'Please check your details.');
    if (field.pattern && !field.pattern.test(value)) return fail(400, field.error);
    answers.push({field, value});
  }
  if (rateLimited()) return fail(429, `Too many requests. Please wait a few minutes or call ${PHONE}.`);

  const token = env.GHL_PRIVATE_TOKEN;
  const locationId = env.GHL_LOCATION_ID;
  if (!token || !locationId) {
    console.error('[lead] GHL_PRIVATE_TOKEN and GHL_LOCATION_ID are not configured');
    return fail(500, `We couldn’t send your request. Please call ${PHONE}.`);
  }
  // Only known pages name themselves in the source; anything else gets the form's own.
  const source = (typeof data.page === 'string' && Object.hasOwn(form.pages, data.page) && form.pages[data.page]) || form.source;
  // The page asks for one full name; GHL keeps first and last names apart.
  const [firstName, ...rest] = data.name.trim().split(/\s+/);
  const contact = {
    locationId,
    firstName,
    ...(rest.length ? {lastName: rest.join(' ')} : {}),
    phone: `+${digits.length === 10 ? '1' : ''}${digits}`,
    email: data.email.trim().toLowerCase(),
    source,
    tags: [],
  };
  if (typeof data.page === 'string' && Object.hasOwn(PAGE_LEAD_TAGS, data.page)) {
    contact.tags.push(PAGE_LEAD_TAGS[data.page]);
  }
  const note = [];
  for (const {field, value} of answers) {
    if (field.contactField) contact[field.contactField] = value;
    if (field.tags) contact.tags.push(field.tags[value]);
    note.push(`${field.label}: ${field.options ? field.options[value] : value}`);
  }
  // Optional SMS consent (A2P 10DLC): two independent unchecked boxes. Only a literal true counts.
  // The choices are recorded either way; the opt-in tags go last, since GHL workflows trigger on tags.
  const smsService = data.smsTransactionalOptIn === true;
  const smsPromo = data.smsMarketingOptIn === true;
  const consentPage = typeof data.page === 'string' && /^\/[\w\-./]{0,200}$/.test(data.page) ? data.page : 'unknown page';
  note.push(
    `Service SMS opt-in: ${smsService ? 'Yes' : 'No'}`,
    `Promotional SMS opt-in: ${smsPromo ? 'Yes' : 'No'}`,
    `SMS consent captured ${now().toISOString()} from ${consentPage}`,
  );
  if (smsService) contact.tags.push('sms-transactional-opt-in');
  if (smsPromo) contact.tags.push('sms-marketing-opt-in');
  // Save a complete submission snapshot before tag-triggered workflows can run.
  // The note is created for every form, including compact forms with no extra answers.
  const inquiryType = 'Google Ads lead';
  const submissionDetails = () => [
    `John Crawford form submission: ${inquiryType}`, `Source: ${source}`,
    `Name: ${data.name.trim()}`, `Phone: ${contact.phone}`, `Email: ${contact.email}`, ...note,
  ].join('\n');
  contact.customFields = [{id: INQUIRY_DETAILS_FIELD_ID, field_value: submissionDetails()}];

  const headers = {Authorization: `Bearer ${token}`, Version: GHL_VERSION, 'Content-Type': 'application/json', Accept: 'application/json'};
  let contactId;
  try {
    const response = await fetcher(`${GHL_API}/contacts/upsert`, {
      method: 'POST', headers,
      // Netlify stops synchronous functions after 10 seconds, and the note needs time too.
      body: JSON.stringify(contact), signal: AbortSignal.timeout(6000),
    });
    const result = await response.json();
    contactId = result?.contact?.id || result?.contactId;
    // Only a contact id confirms the lead reached GHL.
    if (!response.ok || typeof contactId !== 'string' || !contactId) {
      console.error(`[lead] GHL did not confirm the lead (HTTP ${response.status})`);
      return fail(502, `We couldn’t confirm your request. Please call ${PHONE} for help.`);
    }
  } catch (error) {
    console.error(`[lead] GHL request failed: ${error.name}`);
    return fail(502, `We couldn’t confirm your request. Please call ${PHONE} before submitting again.`);
  }
  // The note also lists the ad values; the contact's inquiry-details field stays as it was.
  const adLines = adClickLines(data.adClick);
  const noteBody = [submissionDetails(), ...(adLines.length ? ["Ad and campaign details from the visitor's link:", ...adLines] : [])].join('\n');
  // The contact and snapshot are saved; report a missing alert note to the visitor.
  let noteFailed = false;
  try {
    const response = await fetcher(`${GHL_API}/contacts/${encodeURIComponent(contactId)}/notes`, {
      method: 'POST', headers,
      body: JSON.stringify({body: noteBody}), signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) {
      noteFailed = true;
      console.error(`[lead] GHL did not save the note (HTTP ${response.status})`);
    }
  } catch (error) {
    noteFailed = true;
    console.error(`[lead] GHL note request failed: ${error.name}`);
  }
  const warning = noteFailed
    ? `We received your contact details, but could not save the complete inquiry. Please call ${PHONE} or email john@johncrawford.com.` : '';
  return {status: 200, body: {success: true, contactId, ...(warning ? {warning} : {})}};
}
